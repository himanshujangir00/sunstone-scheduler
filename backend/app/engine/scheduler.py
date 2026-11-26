"""
Core DSA SchedulerEngine: Graph Coloring (DSatur + Welsh-Powell) + Priority Queue + Backtracking CSP.

Pipeline:
1. Session Expansion:
   Converts each (Batch, Subject) curriculum requirement into atomic `SessionNode`
   vertices (1-hr Theory lectures and 2-hr continuous Lab blocks).
2. Priority Queue Initialization (Binary Max-Heap):
   Scores every vertex via `compute_session_priority` so high-constraint items
   (2-hr Labs, visiting faculty, large batches, high-credit subjects) lead.
3. Conflict Graph Construction:
   Adds edges between sessions sharing faculty, batch, or exclusive room bottlenecks.
4. DSatur + Backtracking Solver:
   - Selects the next uncolored vertex using DSatur saturation degree + Max-Heap
     priority + Welsh-Powell static degree.
   - Generates all hard-constraint-valid `(day, slot, room)` candidate colors,
     ordered by soft-constraint penalty and Least-Constraining-Value (LCV) heuristic.
   - Performs Forward Checking: ensures no uncolored neighbor's domain drops to 0.
   - When a dead-end is hit, recursively backtracks (`_backtrack_solve`) to
     reassign earlier nodes until a zero-conflict schedule is found.
5. Real-Time Drag-and-Drop Conflict Validator & Smart Leave Substitution:
   - `validate_move`: evaluates every cell on the timetable grid for a dragged card.
   - `suggest_substitutes`: uses a Max-Heap `SchedulingPriorityQueue` to rank
     available substitute faculty and alternative reschedule slots.
"""

from __future__ import annotations

import time
import uuid
from typing import Optional

from ..models import (
    AffectedClassSubstitution,
    AlgorithmStep,
    Batch,
    ConstraintSummary,
    Faculty,
    RescheduleOption,
    Room,
    ScheduledClass,
    SchedulerStats,
    SlotConflictStatus,
    Subject,
    SubstitutionCandidate,
    TimeSlot,
)
from .conflict_graph import ConflictGraph, SessionNode
from .constraints import ConstraintChecker, entry_occupied_slots
from .priority_queue import SchedulingPriorityQueue, compute_session_priority


class SchedulerEngine:
    """Modular DSA Automated Timetable and Resource Scheduling Engine."""

    def __init__(
        self,
        faculty: list[Faculty],
        subjects: list[Subject],
        batches: list[Batch],
        rooms: list[Room],
        slots: list[TimeSlot],
        days: Optional[list[str]] = None,
        strict_theory_non_lab: bool = True,
    ) -> None:
        self.faculty = faculty
        self.subjects = subjects
        self.batches = batches
        self.rooms = rooms
        self.slots = sorted(slots, key=lambda s: s.order)
        self.teaching_slots = [s for s in self.slots if not s.is_break]
        self.days = days or ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        self.strict_theory_non_lab = strict_theory_non_lab

        self.faculty_map = {f.id: f for f in faculty}
        self.subject_map = {s.id: s for s in subjects}
        self.batch_map = {b.id: b for b in batches}
        self.room_map = {r.id: r for r in rooms}
        self.slot_map = {s.id: s for s in self.slots}

        self.checker = ConstraintChecker(
            faculty_map=self.faculty_map,
            subject_map=self.subject_map,
            batch_map=self.batch_map,
            room_map=self.room_map,
            slot_map=self.slot_map,
            ordered_slots=self.slots,
            strict_theory_non_lab=strict_theory_non_lab,
        )

    def _build_session_nodes(self) -> tuple[list[SessionNode], dict[str, set[str]]]:
        """Expand (Batch, Subject) pairs into schedulable SessionNode vertices."""
        nodes: list[SessionNode] = []
        eligible_rooms_by_session: dict[str, set[str]] = {}

        for subj in self.subjects:
            fac = self.faculty_map.get(subj.faculty_id)
            if not fac:
                continue
            for batch_id in subj.batch_ids:
                batch = self.batch_map.get(batch_id)
                if not batch:
                    continue

                duration = 2 if subj.is_lab else 1
                num_sessions = max(1, subj.hours_per_week // 2) if subj.is_lab else max(1, subj.hours_per_week)

                prio_score, prio_breakdown = compute_session_priority(
                    is_lab=subj.is_lab,
                    credits=subj.credits,
                    faculty=fac,
                    batch=batch,
                    rooms=self.rooms,
                    days=self.days,
                    teaching_slots=self.teaching_slots,
                )

                eligible_room_ids = {
                    r.id
                    for r in self.rooms
                    if r.capacity >= batch.size
                    and (
                        (r.type == "Lab")
                        if subj.is_lab
                        else (not self.strict_theory_non_lab or r.type != "Lab")
                    )
                }

                for occ in range(1, num_sessions + 1):
                    sid = f"{batch.id}__{subj.id}__{occ}"
                    node = SessionNode(
                        session_id=sid,
                        batch_id=batch.id,
                        batch_name=batch.name,
                        subject_id=subj.id,
                        subject_code=subj.code,
                        subject_name=subj.name,
                        faculty_id=fac.id,
                        faculty_name=fac.name,
                        credits=subj.credits,
                        duration_slots=duration,
                        is_lab=subj.is_lab,
                        batch_size=batch.size,
                        occurrence_index=occ,
                        priority_score=prio_score,
                        priority_breakdown=prio_breakdown,
                    )
                    nodes.append(node)
                    eligible_rooms_by_session[sid] = eligible_room_ids

        return nodes, eligible_rooms_by_session

    def _candidate_placements(
        self,
        node: SessionNode,
        current_entries: list[ScheduledClass],
    ) -> list[tuple[int, str, str, str, tuple[str, ...]]]:
        """
        Return all hard-constraint-valid `(soft_penalty, day, start_slot_id, room_id, req_slots)`
        ordered by ascending soft_penalty (best placement first).
        """
        candidates: list[tuple[int, int, int, str, str, str, tuple[str, ...]]] = []

        # Sort rooms so exact-fit capacity rooms are preferred (saves large halls for large batches)
        candidate_rooms = sorted(
            [
                r
                for r in self.rooms
                if r.capacity >= node.batch_size
                and (
                    (r.type == "Lab")
                    if node.is_lab
                    else (not self.strict_theory_non_lab or r.type != "Lab")
                )
            ],
            key=lambda r: (r.capacity - node.batch_size, r.name),
        )

        # Spread days based on occurrence index to encourage even weekly spacing
        day_count = len(self.days)
        start_day_offset = (node.occurrence_index - 1) % max(1, day_count)
        rotated_days = self.days[start_day_offset:] + self.days[:start_day_offset]

        for d_idx, day in enumerate(rotated_days):
            for s_idx, slot in enumerate(self.teaching_slots):
                req_slots = self.checker.get_required_slots(slot.id, node.duration_slots)
                if not req_slots:
                    continue

                # Check faculty availability & overlaps once per (day, slot) before looping rooms
                fac = self.faculty_map[node.faculty_id]
                if fac.availability:
                    avail = set(fac.availability)
                    if any(f"{day}:{sl}" not in avail for sl in req_slots):
                        continue

                for room in candidate_rooms:
                    hard = self.checker.check_hard_constraints(
                        batch_id=node.batch_id,
                        subject_id=node.subject_id,
                        faculty_id=node.faculty_id,
                        room_id=room.id,
                        day=day,
                        start_slot_id=slot.id,
                        duration_slots=node.duration_slots,
                        existing_entries=current_entries,
                    )
                    if not hard.valid:
                        continue

                    soft = self.checker.evaluate_soft_constraints(
                        batch_id=node.batch_id,
                        subject_id=node.subject_id,
                        faculty_id=node.faculty_id,
                        day=day,
                        start_slot_id=slot.id,
                        duration_slots=node.duration_slots,
                        existing_entries=current_entries,
                    )
                    candidates.append(
                        (soft.penalty, d_idx, s_idx, day, slot.id, room.id, req_slots)
                    )

        candidates.sort(key=lambda x: (x[0], x[1], x[2], x[5]))
        return [(c[0], c[3], c[4], c[5], c[6]) for c in candidates]

    def generate(
        self,
        use_backtracking: bool = True,
        max_backtracks: int = 2500,
    ) -> tuple[list[ScheduledClass], list[dict], SchedulerStats]:
        """
        Execute Priority Queue + DSatur Graph Coloring + Recursive Backtracking CSP solver.
        Returns (scheduled_entries, unscheduled_sessions, execution_stats).
        """
        t_start = time.perf_counter()

        nodes, eligible_rooms_by_session = self._build_session_nodes()
        graph = ConflictGraph()
        for n in nodes:
            graph.add_node(n)
        graph.build_edges(eligible_rooms_by_session)

        # Build Max-Heap Priority Queue for initial ordering & telemetry
        pq = SchedulingPriorityQueue[SessionNode](
            mode="max",
            key_fn=lambda n: n.priority_score,
            tie_fn=lambda n: n.session_id,
        )
        pq.heapify(nodes)

        trace: list[AlgorithmStep] = []
        max_trace_len = 80

        for idx, (prio, top_node) in enumerate(pq.to_sorted_list()[:8], start=1):
            trace.append(
                AlgorithmStep(
                    step=idx,
                    phase="PRIORITY_QUEUE",
                    session_id=top_node.session_id,
                    subject_name=top_node.subject_name,
                    batch_name=top_node.batch_name,
                    action=(
                        f"Max-Heap priority {prio:.1f} "
                        f"({'2-hr Lab' if top_node.is_lab else 'Theory'}, "
                        f"deg={graph.static_degree(top_node.session_id)})"
                    ),
                    priority_score=prio,
                )
            )

        unassigned: set[str] = {n.session_id for n in nodes}
        assigned_colors: dict[str, tuple[str, tuple[str, ...]]] = {}
        assigned_entries: dict[str, ScheduledClass] = {}

        state = {
            "backtracks": 0,
            "nodes_visited": 0,
            "step_counter": len(trace),
        }

        def record_trace(
            phase: str,
            node: SessionNode,
            action: str,
            sat: int,
            day: Optional[str] = None,
            slot_id: Optional[str] = None,
            room_id: Optional[str] = None,
        ) -> None:
            if len(trace) >= max_trace_len:
                return
            state["step_counter"] += 1
            room_name = self.room_map[room_id].name if room_id and room_id in self.room_map else None
            trace.append(
                AlgorithmStep(
                    step=state["step_counter"],
                    phase=phase,  # type: ignore[arg-type]
                    session_id=node.session_id,
                    subject_name=node.subject_name,
                    batch_name=node.batch_name,
                    action=action,
                    day=day,
                    slot_id=slot_id,
                    room_name=room_name,
                    saturation_degree=sat,
                    priority_score=node.priority_score,
                )
            )

        def forward_check_ok(candidate_node: SessionNode, new_entry: ScheduledClass) -> bool:
            """Ensure no unassigned neighbor loses all valid placements (CSP Forward Checking)."""
            temp_entries = list(assigned_entries.values()) + [new_entry]
            for nbr_id in graph.adj.get(candidate_node.session_id, set()):
                if nbr_id not in unassigned:
                    continue
                nbr = graph.nodes[nbr_id]
                if not self._candidate_placements(nbr, temp_entries):
                    return False
            return True

        def backtrack_solve() -> bool:
            if not unassigned:
                return True

            next_id = graph.select_next_vertex(unassigned, assigned_colors)
            if next_id is None:
                return True

            node = graph.nodes[next_id]
            sat = graph.saturation_degree(next_id, assigned_colors)
            state["nodes_visited"] += 1

            current_list = list(assigned_entries.values())
            candidates = self._candidate_placements(node, current_list)
            if not candidates:
                return False

            unassigned.remove(next_id)
            for penalty, day, start_slot_id, room_id, req_slots in candidates:
                entry = ScheduledClass(
                    id=f"cls-{uuid.uuid4().hex[:8]}",
                    session_id=node.session_id,
                    batch_id=node.batch_id,
                    subject_id=node.subject_id,
                    faculty_id=node.faculty_id,
                    room_id=room_id,
                    day=day,
                    slot_id=start_slot_id,
                    end_slot_id=req_slots[-1] if len(req_slots) > 1 else None,
                    duration_slots=node.duration_slots,
                    is_lab=node.is_lab,
                )

                if use_backtracking and not forward_check_ok(node, entry):
                    continue

                assigned_entries[next_id] = entry
                assigned_colors[next_id] = (day, req_slots)
                record_trace(
                    "DSATUR_COLOR",
                    node,
                    f"Assigned {day} {start_slot_id} (soft penalty={penalty})",
                    sat,
                    day=day,
                    slot_id=start_slot_id,
                    room_id=room_id,
                )

                if backtrack_solve():
                    return True

                # Dead-end encountered -> undo and backtrack
                del assigned_entries[next_id]
                del assigned_colors[next_id]
                state["backtracks"] += 1
                record_trace(
                    "BACKTRACK",
                    node,
                    f"Backtracking from {day} {start_slot_id} (backtrack #{state['backtracks']})",
                    sat,
                    day=day,
                    slot_id=start_slot_id,
                    room_id=room_id,
                )

                if not use_backtracking or state["backtracks"] >= max_backtracks:
                    unassigned.add(next_id)
                    return False

            unassigned.add(next_id)
            return False

        solved = backtrack_solve()

        # Best-effort greedy recovery for any remaining sessions if exact full solve hit budget
        unscheduled: list[dict] = []
        if not solved and unassigned:
            rem_pq = SchedulingPriorityQueue[SessionNode](
                mode="max", key_fn=lambda n: n.priority_score, tie_fn=lambda n: n.session_id
            )
            rem_pq.heapify([graph.nodes[sid] for sid in unassigned])
            while rem_pq:
                node = rem_pq.pop()
                cands = self._candidate_placements(node, list(assigned_entries.values()))
                if cands:
                    _, day, start_slot_id, room_id, req_slots = cands[0]
                    assigned_entries[node.session_id] = ScheduledClass(
                        id=f"cls-{uuid.uuid4().hex[:8]}",
                        session_id=node.session_id,
                        batch_id=node.batch_id,
                        subject_id=node.subject_id,
                        faculty_id=node.faculty_id,
                        room_id=room_id,
                        day=day,
                        slot_id=start_slot_id,
                        end_slot_id=req_slots[-1] if len(req_slots) > 1 else None,
                        duration_slots=node.duration_slots,
                        is_lab=node.is_lab,
                    )
                    unassigned.discard(node.session_id)
                else:
                    unscheduled.append(
                        {
                            "session_id": node.session_id,
                            "subject_name": node.subject_name,
                            "batch_name": node.batch_name,
                            "faculty_name": node.faculty_name,
                            "reason": "No conflict-free slot/room satisfies all hard constraints.",
                        }
                    )

        final_entries = sorted(
            assigned_entries.values(),
            key=lambda e: (
                self.days.index(e.day) if e.day in self.days else 99,
                self.slot_map[e.slot_id].order if e.slot_id in self.slot_map else 99,
                e.batch_id,
            ),
        )

        # Audit final schedule against all hard and soft constraints
        conflict_count, constraint_summary = self.audit_schedule(final_entries)
        elapsed_ms = round((time.perf_counter() - t_start) * 1000, 2)

        if nodes:
            trace.append(
                AlgorithmStep(
                    step=len(trace) + 1,
                    phase="COMPLETE",
                    session_id="SUMMARY",
                    subject_name="All Courses",
                    batch_name=f"{len(self.batches)} Batches",
                    action=(
                        f"Scheduled {len(final_entries)}/{len(nodes)} sessions in {elapsed_ms} ms "
                        f"({state['backtracks']} backtracks, {conflict_count} conflicts)"
                    ),
                )
            )

        stats = SchedulerStats(
            execution_time_ms=elapsed_ms,
            total_sessions=len(nodes),
            scheduled_count=len(final_entries),
            unscheduled_count=len(unscheduled),
            backtracks_performed=state["backtracks"],
            nodes_visited=state["nodes_visited"],
            graph_vertices=len(nodes),
            graph_edges=graph.edge_count,
            conflict_score=conflict_count,
            constraints_satisfied=constraint_summary,
            algorithm_trace=trace,
        )
        return final_entries, unscheduled, stats

    def audit_schedule(self, entries: list[ScheduledClass]) -> tuple[int, ConstraintSummary]:
        """Verify Hard & Soft constraints across an existing schedule."""
        hard_conflicts = 0
        total_soft_penalty = 0
        consecutive_violations = 0
        same_day_duplicates = 0
        outside_preferred = 0

        for idx, entry in enumerate(entries):
            others = entries[:idx] + entries[idx + 1 :]
            hard = self.checker.check_hard_constraints(
                batch_id=entry.batch_id,
                subject_id=entry.subject_id,
                faculty_id=entry.faculty_id,
                room_id=entry.room_id,
                day=entry.day,
                start_slot_id=entry.slot_id,
                duration_slots=entry.duration_slots,
                existing_entries=others,
            )
            if not hard.valid:
                hard_conflicts += len(hard.reasons)

            soft = self.checker.evaluate_soft_constraints(
                batch_id=entry.batch_id,
                subject_id=entry.subject_id,
                faculty_id=entry.faculty_id,
                day=entry.day,
                start_slot_id=entry.slot_id,
                duration_slots=entry.duration_slots,
                existing_entries=entries[:idx],
            )
            total_soft_penalty += soft.penalty
            consecutive_violations += soft.consecutive_violations
            same_day_duplicates += soft.same_day_duplicates
            outside_preferred += soft.outside_preferred

        # Each pairwise overlap gets counted twice across symmetric entries; normalize
        unique_hard_conflicts = (hard_conflicts + 1) // 2 if hard_conflicts > 0 else 0
        summary = ConstraintSummary(
            hard_constraints_total=7,
            hard_constraints_satisfied=7 if unique_hard_conflicts == 0 else max(0, 7 - min(7, unique_hard_conflicts)),
            soft_constraints_evaluated=4,
            soft_penalty_score=total_soft_penalty,
            consecutive_violations=consecutive_violations,
            same_day_subject_duplicates=same_day_duplicates,
            outside_preferred_window=outside_preferred,
        )
        return unique_hard_conflicts, summary

    def validate_move(
        self,
        entries: list[ScheduledClass],
        entry_id: str,
        target_day: Optional[str] = None,
        target_slot_id: Optional[str] = None,
        target_room_id: Optional[str] = None,
    ) -> tuple[Optional[bool], list[str], dict[str, SlotConflictStatus]]:
        """
        Real-time Drag-and-Drop conflict validator.

        Returns:
        - target_valid, target_reasons (if target_day & target_slot_id provided)
        - slot_map: every `<Day>:<SlotId>` on the grid mapped to green/red status,
          exact conflict reasons, soft warnings, and best available room!
        """
        entry = next((e for e in entries if e.id == entry_id), None)
        if not entry:
            return False, ["Scheduled class entry not found."], {}

        batch = self.batch_map.get(entry.batch_id)
        subject = self.subject_map.get(entry.subject_id)
        if not (batch and subject):
            return False, ["Batch or Subject metadata missing."], {}

        compatible_rooms = sorted(
            [
                r
                for r in self.rooms
                if r.capacity >= batch.size
                and (
                    (r.type == "Lab")
                    if subject.is_lab
                    else (not self.strict_theory_non_lab or r.type != "Lab")
                )
            ],
            key=lambda r: (r.id != entry.room_id, r.capacity - batch.size),
        )

        slot_map: dict[str, SlotConflictStatus] = {}
        for day in self.days:
            for slot in self.teaching_slots:
                cell_key = f"{day}:{slot.id}"

                # If user picked an explicit room (e.g. Classroom view), validate that room specifically;
                # otherwise test the current room first and fall back to any compatible free room.
                if target_room_id:
                    rooms_to_try = [self.room_map[target_room_id]] if target_room_id in self.room_map else []
                else:
                    rooms_to_try = compatible_rooms or ([self.room_map[entry.room_id]] if entry.room_id in self.room_map else [])

                best_valid_room: Optional[Room] = None
                best_soft_warnings: list[str] = []
                best_soft_penalty = 10**9
                fallback_reasons: list[str] = []

                for idx_r, rm in enumerate(rooms_to_try):
                    hard = self.checker.check_hard_constraints(
                        batch_id=entry.batch_id,
                        subject_id=entry.subject_id,
                        faculty_id=entry.faculty_id,
                        room_id=rm.id,
                        day=day,
                        start_slot_id=slot.id,
                        duration_slots=entry.duration_slots,
                        existing_entries=entries,
                        ignore_entry_id=entry.id,
                    )
                    if hard.valid:
                        soft = self.checker.evaluate_soft_constraints(
                            batch_id=entry.batch_id,
                            subject_id=entry.subject_id,
                            faculty_id=entry.faculty_id,
                            day=day,
                            start_slot_id=slot.id,
                            duration_slots=entry.duration_slots,
                            existing_entries=entries,
                            ignore_entry_id=entry.id,
                        )
                        if soft.penalty < best_soft_penalty:
                            best_soft_penalty = soft.penalty
                            best_valid_room = rm
                            best_soft_warnings = soft.warnings
                    elif idx_r == 0:
                        fallback_reasons = hard.reasons

                if best_valid_room:
                    slot_map[cell_key] = SlotConflictStatus(
                        day=day,
                        slot_id=slot.id,
                        valid=True,
                        reasons=[],
                        soft_warnings=best_soft_warnings,
                        suggested_room_id=best_valid_room.id,
                        suggested_room_name=best_valid_room.name,
                    )
                else:
                    slot_map[cell_key] = SlotConflictStatus(
                        day=day,
                        slot_id=slot.id,
                        valid=False,
                        reasons=fallback_reasons or ["Conflict: No compatible room available at this slot."],
                    )

        target_valid: Optional[bool] = None
        target_reasons: list[str] = []
        if target_day and target_slot_id:
            key = f"{target_day}:{target_slot_id}"
            if key in slot_map:
                target_valid = slot_map[key].valid
                target_reasons = slot_map[key].reasons
            else:
                target_valid = False
                target_reasons = ["Invalid target day or break slot."]

        return target_valid, target_reasons, slot_map

    def suggest_substitutes(
        self,
        entries: list[ScheduledClass],
        faculty_id: str,
        day: str,
        slot_id: str,
    ) -> list[AffectedClassSubstitution]:
        """
        Emergency Leave / Smart Substitution Tool.

        Finds all classes taught by `faculty_id` on `(day, slot_id)` (including 2-hr labs
        covering that slot) and uses a Max-Heap `SchedulingPriorityQueue` to rank the best
        available substitute faculty, plus computes conflict-free Reschedule options.
        """
        affected = [
            e
            for e in entries
            if e.faculty_id == faculty_id
            and e.day == day
            and slot_id in entry_occupied_slots(e)
        ]

        # Precompute weekly teaching load per faculty
        weekly_hours: dict[str, int] = {f.id: 0 for f in self.faculty}
        for e in entries:
            weekly_hours[e.faculty_id] = weekly_hours.get(e.faculty_id, 0) + e.duration_slots

        results: list[AffectedClassSubstitution] = []
        for entry in affected:
            subj = self.subject_map.get(entry.subject_id)
            batch = self.batch_map.get(entry.batch_id)
            room = self.room_map.get(entry.room_id)
            req_slots = entry_occupied_slots(entry)

            # Rank candidate substitute teachers with Max-Heap Priority Queue
            pq = SchedulingPriorityQueue[SubstitutionCandidate](
                mode="max",
                key_fn=lambda c: c.score,
                tie_fn=lambda c: c.faculty_id,
            )

            for cand in self.faculty:
                if cand.id == faculty_id:
                    continue

                # Hard check: candidate must pass hard constraints for this class & slot
                hard = self.checker.check_hard_constraints(
                    batch_id=entry.batch_id,
                    subject_id=entry.subject_id,
                    faculty_id=cand.id,
                    room_id=entry.room_id,
                    day=entry.day,
                    start_slot_id=entry.slot_id,
                    duration_slots=entry.duration_slots,
                    existing_entries=entries,
                    ignore_entry_id=entry.id,
                )
                if not hard.valid:
                    continue

                reasons: list[str] = [f"Free on {entry.day} ({', '.join(req_slots)})"]
                score = 20.0

                same_dept = bool(subj and cand.department.lower() == subj.department.lower())
                if same_dept:
                    score += 25.0
                    reasons.append(f"Same department ({cand.department})")

                # Expertise match check against subject name/code/tags
                expertise_match = False
                if subj:
                    subj_tokens = set((subj.name + " " + subj.code).lower().split())
                    for tag in cand.expertise_tags:
                        if any(tok in tag.lower() or tag.lower() in subj.name.lower() for tok in subj_tokens if len(tok) > 2):
                            expertise_match = True
                            break
                if expertise_match:
                    score += 35.0
                    reasons.append("Subject expertise match")

                # Workload headroom
                cur_hrs = weekly_hours.get(cand.id, 0)
                headroom_ratio = max(0.0, (cand.max_hours_per_week - cur_hrs) / max(1, cand.max_hours_per_week))
                score += round(20.0 * headroom_ratio, 2)
                reasons.append(f"Weekly load {cur_hrs}/{cand.max_hours_per_week} hrs")

                # Consecutive streak impact
                soft = self.checker.evaluate_soft_constraints(
                    batch_id=entry.batch_id,
                    subject_id=entry.subject_id,
                    faculty_id=cand.id,
                    day=entry.day,
                    start_slot_id=entry.slot_id,
                    duration_slots=entry.duration_slots,
                    existing_entries=entries,
                    ignore_entry_id=entry.id,
                )
                day_indices = {
                    self.checker.teaching_slot_order[sid]
                    for sid in req_slots
                    if sid in self.checker.teaching_slot_order
                }
                for e2 in entries:
                    if e2.day == entry.day and e2.faculty_id == cand.id:
                        for sid in entry_occupied_slots(e2):
                            if sid in self.checker.teaching_slot_order:
                                day_indices.add(self.checker.teaching_slot_order[sid])
                streak_after = self.checker._max_consecutive_streak(day_indices)
                if streak_after <= 2:
                    score += 10.0
                else:
                    score -= 15.0
                    reasons.append(f"Creates {streak_after}-hr consecutive streak")

                if soft.outside_preferred == 0 and cand.preferred_slots:
                    score += 8.0
                    reasons.append("Matches preferred time window")

                pq.push(
                    SubstitutionCandidate(
                        faculty_id=cand.id,
                        faculty_name=cand.name,
                        department=cand.department,
                        score=round(score, 1),
                        current_weekly_hours=cur_hrs,
                        max_hours_per_week=cand.max_hours_per_week,
                        same_department=same_dept,
                        expertise_match=expertise_match,
                        consecutive_after_assign=streak_after,
                        reasons=reasons,
                    )
                )

            ranked_candidates: list[SubstitutionCandidate] = []
            while pq:
                ranked_candidates.append(pq.pop())

            # Also compute top reschedule slots for the original faculty on OTHER days
            reschedule_options: list[RescheduleOption] = []
            if subj and batch:
                dummy_node = SessionNode(
                    session_id=entry.session_id,
                    batch_id=entry.batch_id,
                    batch_name=batch.name,
                    subject_id=entry.subject_id,
                    subject_code=subj.code,
                    subject_name=subj.name,
                    faculty_id=entry.faculty_id,
                    faculty_name=self.faculty_map[entry.faculty_id].name if entry.faculty_id in self.faculty_map else entry.faculty_id,
                    credits=subj.credits,
                    duration_slots=entry.duration_slots,
                    is_lab=entry.is_lab,
                    batch_size=batch.size,
                    occurrence_index=1,
                )
                other_entries = [e for e in entries if e.id != entry.id]
                for pen, r_day, r_slot, r_room, _ in self._candidate_placements(dummy_node, other_entries):
                    if r_day == day and r_slot == entry.slot_id:
                        continue
                    slot_obj = self.slot_map.get(r_slot)
                    room_obj = self.room_map.get(r_room)
                    reschedule_options.append(
                        RescheduleOption(
                            day=r_day,
                            slot_id=r_slot,
                            slot_label=slot_obj.label if slot_obj else r_slot,
                            room_id=r_room,
                            room_name=room_obj.name if room_obj else r_room,
                            soft_penalty=pen,
                        )
                    )
                    if len(reschedule_options) >= 6:
                        break

            results.append(
                AffectedClassSubstitution(
                    entry=entry,
                    subject_name=subj.name if subj else entry.subject_id,
                    batch_name=batch.name if batch else entry.batch_id,
                    room_name=room.name if room else entry.room_id,
                    candidates=ranked_candidates,
                    reschedule_options=reschedule_options,
                )
            )

        return results
