"""
Conflict Graph Modeling (Welsh-Powell & DSatur Graph Coloring).

Models each weekly lecture or 2-hour continuous lab session as a vertex
(`SessionNode`) in an undirected graph G = (V, E).

An edge (u, v) exists between two sessions u and v whenever they share a
resource that prevents them from occupying overlapping time slots:
- Same Faculty (professor cannot be in two classrooms at once)
- Same Student Batch (students cannot attend two classes simultaneously)
- Exclusive Room Bottleneck (when two labs both depend on the sole compatible Lab room)

Vertices are ordered dynamically using:
1. DSatur (Degree of Saturation): count of distinct (day, slot) colors
   already assigned to neighboring vertices.
2. Priority Queue tie-breaker: constrained-resource priority score.
3. Welsh-Powell Static Degree: total neighbor count in G.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


@dataclass
class SessionNode:
    """Vertex in the timetable Conflict Graph."""

    session_id: str
    batch_id: str
    batch_name: str
    subject_id: str
    subject_code: str
    subject_name: str
    faculty_id: str
    faculty_name: str
    credits: int
    duration_slots: int  # 1 for theory lecture, 2 for continuous lab
    is_lab: bool
    batch_size: int
    occurrence_index: int  # 1..weekly_sessions
    priority_score: float = 0.0
    priority_breakdown: dict[str, float] = field(default_factory=dict)


class ConflictGraph:
    """Undirected Conflict Graph supporting Welsh-Powell & DSatur coloring heuristics."""

    def __init__(self) -> None:
        self.nodes: dict[str, SessionNode] = {}
        self.adj: dict[str, set[str]] = {}
        self.edge_reasons: dict[tuple[str, str], list[str]] = {}

    def add_node(self, node: SessionNode) -> None:
        self.nodes[node.session_id] = node
        self.adj.setdefault(node.session_id, set())

    def add_edge(self, u: str, v: str, reason: str) -> None:
        if u == v:
            return
        self.adj.setdefault(u, set()).add(v)
        self.adj.setdefault(v, set()).add(u)
        key = (u, v) if u < v else (v, u)
        reasons = self.edge_reasons.setdefault(key, [])
        if reason not in reasons:
            reasons.append(reason)

    def build_edges(self, eligible_room_ids_by_session: dict[str, set[str]]) -> None:
        """Construct edges between any two sessions sharing faculty, batch, or sole room."""
        session_ids = list(self.nodes.keys())
        n = len(session_ids)
        for i in range(n):
            u_id = session_ids[i]
            u = self.nodes[u_id]
            u_rooms = eligible_room_ids_by_session.get(u_id, set())
            for j in range(i + 1, n):
                v_id = session_ids[j]
                v = self.nodes[v_id]

                if u.faculty_id == v.faculty_id:
                    self.add_edge(u_id, v_id, f"Shared Faculty: {u.faculty_name}")
                if u.batch_id == v.batch_id:
                    self.add_edge(u_id, v_id, f"Shared Batch: {u.batch_name}")

                # Exclusive single-room contention (e.g. only 1 suitable Lab for both)
                v_rooms = eligible_room_ids_by_session.get(v_id, set())
                if len(u_rooms) == 1 and u_rooms == v_rooms:
                    only_room = next(iter(u_rooms))
                    self.add_edge(u_id, v_id, f"Exclusive Room Contention: {only_room}")

    def static_degree(self, session_id: str) -> int:
        """Welsh-Powell static degree: number of conflicting neighbors."""
        return len(self.adj.get(session_id, set()))

    def saturation_degree(
        self,
        session_id: str,
        assigned_colors: dict[str, tuple[str, tuple[str, ...]]],
    ) -> int:
        """
        DSatur metric: count of distinct time-slot colors among already-colored neighbors.
        A color is represented as (day, slot_id) occupied by a neighbor.
        """
        neighbor_slot_colors: set[tuple[str, str]] = set()
        for nbr in self.adj.get(session_id, set()):
            if nbr in assigned_colors:
                day, slot_ids = assigned_colors[nbr]
                for sid in slot_ids:
                    neighbor_slot_colors.add((day, sid))
        return len(neighbor_slot_colors)

    def select_next_vertex(
        self,
        unassigned: set[str],
        assigned_colors: dict[str, tuple[str, tuple[str, ...]]],
    ) -> Optional[str]:
        """
        Select the next vertex to color using hybrid DSatur + Priority Queue + Welsh-Powell.

        Ordering tuple (maximizing):
        1. saturation_degree (DSatur: most constrained by already-colored neighbors)
        2. priority_score    (Priority Queue: 2-hr Labs, visiting faculty, scarce rooms)
        3. static_degree     (Welsh-Powell: highest total conflict degree)
        4. deterministic session_id fallback
        """
        if not unassigned:
            return None

        best_id: Optional[str] = None
        best_rank: Optional[tuple[int, float, int, str]] = None
        for sid in unassigned:
            sat = self.saturation_degree(sid, assigned_colors)
            node = self.nodes[sid]
            deg = self.static_degree(sid)
            # Invert session_id direction via separate comparison
            rank = (sat, node.priority_score, deg, sid)
            if best_rank is None:
                best_rank = rank
                best_id = sid
            else:
                if (rank[0], rank[1], rank[2]) > (best_rank[0], best_rank[1], best_rank[2]):
                    best_rank = rank
                    best_id = sid
                elif (rank[0], rank[1], rank[2]) == (
                    best_rank[0],
                    best_rank[1],
                    best_rank[2],
                ) and rank[3] < best_rank[3]:
                    best_rank = rank
                    best_id = sid
        return best_id

    @property
    def edge_count(self) -> int:
        return sum(len(nbrs) for nbrs in self.adj.values()) // 2
