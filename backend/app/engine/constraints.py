"""
Constraint Satisfaction (CSP) Checker for Timetable Scheduling & Drag-and-Drop Validation.

Enforces:
Hard Constraints (must all hold for a conflict-free timetable):
  H1. Zero Faculty Overlap   - Faculty cannot teach two sessions in the same slot.
  H2. Zero Batch Overlap     - Batch cannot attend two sessions in the same slot.
  H3. Zero Room Overlap      - Room cannot host two sessions in the same slot.
  H4. Room Capacity          - Room capacity >= batch student count.
  H5. Room Type Compatibility - 2-hr Lab subjects strictly assigned to Lab rooms.
  H6. Faculty Availability   - Respects faculty day:slot availability matrix.
  H7. Continuous Lab Block   - 2-hr Labs require two consecutive non-break slots on the same day.

Soft Constraints (scored as penalties to optimize schedule quality):
  S1. Max Consecutive Faculty - Avoid >2 consecutive lectures for any faculty.
  S2. Even Weekly Distribution - Avoid scheduling the same subject twice on the same day for a batch.
  S3. Faculty Preferred Window - Respect faculty preferred time slots.
  S4. Balanced Daily Batch Load - Gently balance classes across Mon-Sat.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Optional

from ..models import Batch, Faculty, Room, ScheduledClass, Subject, TimeSlot


@dataclass
class HardCheckResult:
    valid: bool
    reasons: list[str]


@dataclass
class SoftEvalResult:
    penalty: int
    warnings: list[str]
    consecutive_violations: int = 0
    same_day_duplicates: int = 0
    outside_preferred: int = 0


def entry_occupied_slots(entry: ScheduledClass) -> tuple[str, ...]:
    """Return tuple of 1 or 2 slot IDs occupied by a ScheduledClass."""
    if entry.end_slot_id and entry.end_slot_id != entry.slot_id:
        return (entry.slot_id, entry.end_slot_id)
    return (entry.slot_id,)


class ConstraintChecker:
    """Evaluates Hard and Soft CSP constraints for scheduling and manual DnD moves."""

    def __init__(
        self,
        faculty_map: dict[str, Faculty],
        subject_map: dict[str, Subject],
        batch_map: dict[str, Batch],
        room_map: dict[str, Room],
        slot_map: dict[str, TimeSlot],
        ordered_slots: list[TimeSlot],
        strict_theory_non_lab: bool = True,
    ) -> None:
        self.faculty_map = faculty_map
        self.subject_map = subject_map
        self.batch_map = batch_map
        self.room_map = room_map
        self.slot_map = slot_map
        self.ordered_slots = sorted(ordered_slots, key=lambda s: s.order)
        self.strict_theory_non_lab = strict_theory_non_lab

        # Precompute consecutive non-break slot pairs for 2-hour continuous Labs
        self.next_teaching_slot: dict[str, Optional[TimeSlot]] = {}
        for idx, slot in enumerate(self.ordered_slots):
            if slot.is_break:
                self.next_teaching_slot[slot.id] = None
                continue
            if idx + 1 < len(self.ordered_slots):
                nxt = self.ordered_slots[idx + 1]
                # Adjacent only if immediately next in order AND not a lunch/break slot
                if not nxt.is_break and nxt.order == slot.order + 1:
                    self.next_teaching_slot[slot.id] = nxt
                else:
                    self.next_teaching_slot[slot.id] = None
            else:
                self.next_teaching_slot[slot.id] = None

        self.teaching_slot_order = {
            s.id: idx for idx, s in enumerate([sl for sl in self.ordered_slots if not sl.is_break])
        }

    def get_required_slots(self, start_slot_id: str, duration_slots: int) -> Optional[tuple[str, ...]]:
        """Return tuple of slot IDs needed (1 for theory, 2 consecutive non-break for lab)."""
        start_slot = self.slot_map.get(start_slot_id)
        if not start_slot or start_slot.is_break:
            return None
        if duration_slots <= 1:
            return (start_slot_id,)
        nxt = self.next_teaching_slot.get(start_slot_id)
        if not nxt:
            return None
        return (start_slot_id, nxt.id)

    def check_hard_constraints(
        self,
        *,
        batch_id: str,
        subject_id: str,
        faculty_id: str,
        room_id: str,
        day: str,
        start_slot_id: str,
        duration_slots: int,
        existing_entries: Iterable[ScheduledClass],
        ignore_entry_id: Optional[str] = None,
    ) -> HardCheckResult:
        """Check all 7 Hard CSP constraints and return exact human-readable conflict reasons."""
        reasons: list[str] = []

        batch = self.batch_map.get(batch_id)
        subject = self.subject_map.get(subject_id)
        faculty = self.faculty_map.get(faculty_id)
        room = self.room_map.get(room_id)

        if not (batch and subject and faculty and room):
            return HardCheckResult(valid=False, reasons=["Missing batch, subject, faculty, or room definition."])

        # H7. Continuous Lab Block & non-break check
        req_slots = self.get_required_slots(start_slot_id, duration_slots)
        if not req_slots:
            if duration_slots > 1:
                reasons.append(
                    f"Conflict: 2-hr Lab '{subject.name}' requires two consecutive non-break slots (cannot cross lunch or end of day)."
                )
            else:
                reasons.append("Conflict: Target slot is a break/lunch period or invalid.")
            return HardCheckResult(valid=False, reasons=reasons)

        # H4. Room Capacity >= Batch Size
        if room.capacity < batch.size:
            reasons.append(
                f"Conflict: Room {room.name} capacity ({room.capacity}) is smaller than {batch.name} ({batch.size} students)."
            )

        # H5. Lab subjects strictly in Lab rooms; theory prefers Lecture/Seminar Halls
        if subject.is_lab and room.type != "Lab":
            reasons.append(
                f"Conflict: Lab subject '{subject.name}' must be assigned to a Lab room ({room.name} is {room.type})."
            )
        elif not subject.is_lab and self.strict_theory_non_lab and room.type == "Lab":
            reasons.append(
                f"Conflict: Theory class '{subject.name}' should not occupy Lab room {room.name}."
            )

        # H6. Faculty Availability Matrix
        if faculty.availability:
            avail_set = set(faculty.availability)
            for sid in req_slots:
                key = f"{day}:{sid}"
                if key not in avail_set:
                    slot_lbl = self.slot_map[sid].label if sid in self.slot_map else sid
                    reasons.append(
                        f"Conflict: {faculty.name} is unavailable on {day} ({slot_lbl})."
                    )

        # H1, H2, H3. Resource Overlap checks against existing schedule
        req_slot_set = set(req_slots)
        for entry in existing_entries:
            if ignore_entry_id and entry.id == ignore_entry_id:
                continue
            if entry.day != day:
                continue
            occupied = set(entry_occupied_slots(entry))
            if not (req_slot_set & occupied):
                continue

            other_room = self.room_map.get(entry.room_id)
            other_room_name = other_room.name if other_room else entry.room_id
            other_batch = self.batch_map.get(entry.batch_id)
            other_batch_name = other_batch.name if other_batch else entry.batch_id
            other_subj = self.subject_map.get(entry.subject_id)
            other_subj_name = other_subj.name if other_subj else entry.subject_id
            other_fac = self.faculty_map.get(entry.faculty_id)
            other_fac_name = other_fac.name if other_fac else entry.faculty_id

            if entry.faculty_id == faculty_id:
                reasons.append(
                    f"Conflict: {faculty.name} is already in {other_room_name} teaching {other_subj_name} ({other_batch_name})."
                )
            if entry.batch_id == batch_id:
                reasons.append(
                    f"Conflict: {batch.name} already has {other_subj_name} with {other_fac_name} in {other_room_name}."
                )
            if entry.room_id == room_id:
                reasons.append(
                    f"Conflict: {room.name} is already booked by {other_batch_name} ({other_subj_name})."
                )

        return HardCheckResult(valid=len(reasons) == 0, reasons=reasons)

    def evaluate_soft_constraints(
        self,
        *,
        batch_id: str,
        subject_id: str,
        faculty_id: str,
        day: str,
        start_slot_id: str,
        duration_slots: int,
        existing_entries: Iterable[ScheduledClass],
        ignore_entry_id: Optional[str] = None,
    ) -> SoftEvalResult:
        """Score Soft CSP preferences for candidate placement."""
        penalty = 0
        warnings: list[str] = []
        consecutive_violations = 0
        same_day_duplicates = 0
        outside_preferred = 0

        faculty = self.faculty_map.get(faculty_id)
        subject = self.subject_map.get(subject_id)
        req_slots = self.get_required_slots(start_slot_id, duration_slots) or (start_slot_id,)

        # S3. Faculty Preferred Window
        if faculty and faculty.preferred_slots:
            pref_set = set(faculty.preferred_slots)
            if any(f"{day}:{sid}" not in pref_set for sid in req_slots):
                penalty += 10
                outside_preferred += 1
                warnings.append(f"Outside {faculty.name}'s preferred time window.")

        # Gather same-day entries for faculty streak & batch daily distribution
        faculty_day_indices: set[int] = {
            self.teaching_slot_order[sid]
            for sid in req_slots
            if sid in self.teaching_slot_order
        }
        batch_day_count = 0
        same_subject_same_day = False

        for entry in existing_entries:
            if ignore_entry_id and entry.id == ignore_entry_id:
                continue
            if entry.day != day:
                continue
            if entry.faculty_id == faculty_id:
                for sid in entry_occupied_slots(entry):
                    if sid in self.teaching_slot_order:
                        faculty_day_indices.add(self.teaching_slot_order[sid])
            if entry.batch_id == batch_id:
                batch_day_count += 1
                if entry.subject_id == subject_id:
                    same_subject_same_day = True

        # S2. Even Weekly Distribution (avoid duplicate subject on same day)
        if same_subject_same_day:
            penalty += 22
            same_day_duplicates += 1
            subj_name = subject.name if subject else subject_id
            warnings.append(f"{subj_name} is already scheduled on {day} for this batch.")

        # S1. Avoid >2 consecutive teaching slots for faculty on the same day
        max_streak = self._max_consecutive_streak(faculty_day_indices)
        if max_streak > 2:
            penalty += 25 * (max_streak - 2)
            consecutive_violations += 1
            fac_name = faculty.name if faculty else faculty_id
            warnings.append(f"{fac_name} would have {max_streak} consecutive slots on {day}.")

        # S4. Balanced Daily Load
        penalty += 3 * batch_day_count

        return SoftEvalResult(
            penalty=penalty,
            warnings=warnings,
            consecutive_violations=consecutive_violations,
            same_day_duplicates=same_day_duplicates,
            outside_preferred=outside_preferred,
        )

    @staticmethod
    def _max_consecutive_streak(indices: set[int]) -> int:
        if not indices:
            return 0
        sorted_idx = sorted(indices)
        best = 1
        cur = 1
        for i in range(1, len(sorted_idx)):
            if sorted_idx[i] == sorted_idx[i - 1] + 1:
                cur += 1
                best = max(best, cur)
            else:
                cur = 1
        return best
