"""
Priority Queue (Binary Min/Max Heap) for Resource-Constrained Scheduling.

Implements a generic binary heap from scratch so that:
1. During timetable generation, the most constrained teaching sessions
   (2-hour continuous Labs, visiting faculty with tight availability windows,
   high-credit core courses, and large batches requiring scarce rooms) are
   popped and scheduled first.
2. During emergency faculty leave substitution, candidate replacement teachers
   are ranked via a Max-Heap by suitability score (subject expertise, free
   availability, low weekly load, and zero consecutive streak penalty).

Time Complexity:
- push(item): O(log N)
- pop():      O(log N)
- peek():     O(1)
- heapify():  O(N) via Floyd's bottom-up build
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Generic, Literal, Optional, Sequence, TypeVar

from ..models import Batch, Faculty, Room, Subject, TimeSlot

T = TypeVar("T")


@dataclass
class _HeapNode(Generic[T]):
    priority: float
    tie_breaker: str
    item: T


class SchedulingPriorityQueue(Generic[T]):
    """Explicit Binary Heap supporting both Min-Heap and Max-Heap modes."""

    def __init__(
        self,
        mode: Literal["min", "max"] = "max",
        key_fn: Optional[Callable[[T], float]] = None,
        tie_fn: Optional[Callable[[T], str]] = None,
    ) -> None:
        self.mode = mode
        self._key_fn = key_fn or (lambda x: float(x))  # type: ignore[arg-type]
        self._tie_fn = tie_fn or (lambda x: str(x))
        self._heap: list[_HeapNode[T]] = []

    def __len__(self) -> int:
        return len(self._heap)

    def __bool__(self) -> bool:
        return len(self._heap) > 0

    def _higher_priority(self, a: _HeapNode[T], b: _HeapNode[T]) -> bool:
        """Return True if node `a` should sit above node `b` in the heap."""
        if a.priority != b.priority:
            return a.priority > b.priority if self.mode == "max" else a.priority < b.priority
        # Deterministic lexicographical tie-breaker
        return a.tie_breaker < b.tie_breaker

    def _sift_up(self, idx: int) -> None:
        """Restore heap invariant bottom-up in O(log N)."""
        while idx > 0:
            parent = (idx - 1) // 2
            if self._higher_priority(self._heap[idx], self._heap[parent]):
                self._heap[idx], self._heap[parent] = self._heap[parent], self._heap[idx]
                idx = parent
            else:
                break

    def _sift_down(self, idx: int) -> None:
        """Restore heap invariant top-down in O(log N)."""
        n = len(self._heap)
        while True:
            best = idx
            left = 2 * idx + 1
            right = 2 * idx + 2

            if left < n and self._higher_priority(self._heap[left], self._heap[best]):
                best = left
            if right < n and self._higher_priority(self._heap[right], self._heap[best]):
                best = right

            if best != idx:
                self._heap[idx], self._heap[best] = self._heap[best], self._heap[idx]
                idx = best
            else:
                break

    def heapify(self, items: Sequence[T]) -> None:
        """Build heap in O(N) time using Floyd's bottom-up algorithm."""
        self._heap = [
            _HeapNode(
                priority=float(self._key_fn(item)),
                tie_breaker=self._tie_fn(item),
                item=item,
            )
            for item in items
        ]
        for idx in range((len(self._heap) // 2) - 1, -1, -1):
            self._sift_down(idx)

    def push(self, item: T, priority: Optional[float] = None) -> None:
        """Insert item into heap in O(log N)."""
        prio = float(priority) if priority is not None else float(self._key_fn(item))
        node = _HeapNode(priority=prio, tie_breaker=self._tie_fn(item), item=item)
        self._heap.append(node)
        self._sift_up(len(self._heap) - 1)

    def peek(self) -> Optional[T]:
        """Return top-priority item without removing it in O(1)."""
        return self._heap[0].item if self._heap else None

    def pop(self) -> T:
        """Remove and return top-priority item in O(log N)."""
        if not self._heap:
            raise IndexError("pop from empty SchedulingPriorityQueue")
        top = self._heap[0].item
        last = self._heap.pop()
        if self._heap:
            self._heap[0] = last
            self._sift_down(0)
        return top

    def to_sorted_list(self) -> list[tuple[float, T]]:
        """Non-destructive snapshot of items ordered by priority."""
        clone = SchedulingPriorityQueue[T](
            mode=self.mode, key_fn=self._key_fn, tie_fn=self._tie_fn
        )
        clone._heap = list(self._heap)
        ordered: list[tuple[float, T]] = []
        while clone:
            top_node = clone._heap[0]
            ordered.append((top_node.priority, clone.pop()))
        return ordered


def compute_session_priority(
    is_lab: bool,
    credits: int,
    faculty: Faculty,
    batch: Batch,
    rooms: Sequence[Room],
    days: Sequence[str],
    teaching_slots: Sequence[TimeSlot],
) -> tuple[float, dict[str, float]]:
    """
    Compute scheduling urgency score for a class session.

    Higher score => scheduled earlier by the Max-Heap Priority Queue:
    1. 2-hour continuous Lab blocks (+45) need paired adjacent slots & Lab rooms.
    2. Tight faculty availability (visiting/part-time) gets up to +40.
    3. Scarce eligible rooms (e.g. only 1-2 rooms large enough / Lab type) up to +30.
    4. High-credit core subjects receive +5 per credit.
    """
    total_grid_slots = max(1, len(days) * len(teaching_slots))
    available_count = (
        len(faculty.availability) if faculty.availability else total_grid_slots
    )
    availability_ratio = min(1.0, available_count / total_grid_slots)

    eligible_rooms = [
        r
        for r in rooms
        if r.capacity >= batch.size
        and ((r.type == "Lab") if is_lab else (r.type != "Lab"))
    ]
    room_scarcity = 30.0 / max(1, len(eligible_rooms))
    lab_bonus = 45.0 if is_lab else 0.0
    visiting_bonus = 15.0 if faculty.is_visiting else 0.0
    availability_scarcity = 35.0 * (1.0 - availability_ratio)
    credit_weight = 5.0 * credits

    score = round(
        lab_bonus + visiting_bonus + availability_scarcity + room_scarcity + credit_weight,
        2,
    )
    breakdown = {
        "lab_bonus": lab_bonus,
        "visiting_bonus": visiting_bonus,
        "availability_scarcity": round(availability_scarcity, 2),
        "room_scarcity": round(room_scarcity, 2),
        "credit_weight": credit_weight,
    }
    return score, breakdown
