"""Domain models and API schemas for the Automated College Timetable System."""

from typing import Literal, Optional
from pydantic import BaseModel, Field


class Faculty(BaseModel):
    id: str
    name: str
    email: str = ""
    department: str = "Computer Science"
    designation: str = "Assistant Professor"
    is_visiting: bool = False
    max_hours_per_week: int = 18
    # Slot keys formatted as "<Day>:<SlotId>", e.g. "Mon:S1". Empty list => available all slots.
    availability: list[str] = Field(default_factory=list)
    preferred_slots: list[str] = Field(default_factory=list)
    expertise_tags: list[str] = Field(default_factory=list)


class Subject(BaseModel):
    id: str
    code: str
    name: str
    credits: int = 3
    hours_per_week: int = 3
    is_lab: bool = False  # True => 2-hour continuous Lab block
    department: str = "Computer Science"
    batch_ids: list[str] = Field(default_factory=list)
    faculty_id: str = ""
    color: str = "#4f46e5"


class Batch(BaseModel):
    id: str
    name: str
    program: str = "B.Tech"
    semester: int = 3
    size: int = 60


class Room(BaseModel):
    id: str
    name: str
    capacity: int = 60
    type: Literal["Lecture Hall", "Lab", "Seminar Hall"] = "Lecture Hall"
    building: str = "Academic Block A"
    equipment: list[str] = Field(default_factory=list)


class TimeSlot(BaseModel):
    id: str
    label: str  # e.g. "09:00 - 10:00"
    start_time: str  # "09:00"
    end_time: str  # "10:00"
    order: int
    is_break: bool = False


class ScheduledClass(BaseModel):
    id: str
    session_id: str
    batch_id: str
    subject_id: str
    faculty_id: str
    room_id: str
    day: str
    slot_id: str
    end_slot_id: Optional[str] = None  # Populated for 2-hour continuous labs
    duration_slots: int = 1
    is_lab: bool = False
    is_substituted: bool = False
    original_faculty_id: Optional[str] = None


class ConstraintSummary(BaseModel):
    hard_constraints_total: int = 7
    hard_constraints_satisfied: int = 7
    soft_constraints_evaluated: int = 4
    soft_penalty_score: int = 0
    consecutive_violations: int = 0
    same_day_subject_duplicates: int = 0
    outside_preferred_window: int = 0


class AlgorithmStep(BaseModel):
    step: int
    phase: Literal["PRIORITY_QUEUE", "DSATUR_COLOR", "BACKTRACK", "COMPLETE"]
    session_id: str
    subject_name: str
    batch_name: str
    action: str
    day: Optional[str] = None
    slot_id: Optional[str] = None
    room_name: Optional[str] = None
    saturation_degree: int = 0
    priority_score: float = 0.0


class SchedulerStats(BaseModel):
    execution_time_ms: float
    total_sessions: int
    scheduled_count: int
    unscheduled_count: int
    backtracks_performed: int
    nodes_visited: int
    graph_vertices: int
    graph_edges: int
    conflict_score: int
    constraints_satisfied: ConstraintSummary
    algorithm_trace: list[AlgorithmStep] = Field(default_factory=list)


class GenerateRequest(BaseModel):
    days: list[str] = Field(
        default_factory=lambda: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    )
    use_backtracking: bool = True
    max_backtracks: int = 2500
    strict_theory_non_lab: bool = True


class GenerateResponse(BaseModel):
    entries: list[ScheduledClass]
    unscheduled: list[dict]
    stats: SchedulerStats


class MoveValidationRequest(BaseModel):
    entry_id: str
    target_day: Optional[str] = None
    target_slot_id: Optional[str] = None
    target_room_id: Optional[str] = None


class SlotConflictStatus(BaseModel):
    day: str
    slot_id: str
    valid: bool
    reasons: list[str] = Field(default_factory=list)
    soft_warnings: list[str] = Field(default_factory=list)
    suggested_room_id: Optional[str] = None
    suggested_room_name: Optional[str] = None


class MoveValidationResponse(BaseModel):
    entry_id: str
    target_valid: Optional[bool] = None
    target_reasons: list[str] = Field(default_factory=list)
    slot_map: dict[str, SlotConflictStatus] = Field(default_factory=dict)


class ApplyMoveRequest(BaseModel):
    entry_id: str
    target_day: str
    target_slot_id: str
    target_room_id: Optional[str] = None
    force: bool = False


class SubstitutionRequest(BaseModel):
    faculty_id: str
    day: str
    slot_id: str


class SubstitutionCandidate(BaseModel):
    faculty_id: str
    faculty_name: str
    department: str
    score: float
    current_weekly_hours: int
    max_hours_per_week: int
    same_department: bool
    expertise_match: bool
    consecutive_after_assign: int
    reasons: list[str]


class RescheduleOption(BaseModel):
    day: str
    slot_id: str
    slot_label: str
    room_id: str
    room_name: str
    soft_penalty: int


class AffectedClassSubstitution(BaseModel):
    entry: ScheduledClass
    subject_name: str
    batch_name: str
    room_name: str
    candidates: list[SubstitutionCandidate]
    reschedule_options: list[RescheduleOption]


class AssignSubstituteRequest(BaseModel):
    entry_id: str
    substitute_faculty_id: str


class BulkImportRequest(BaseModel):
    resource_type: Literal["faculty", "subjects", "rooms", "batches", "slots"]
    items: list[dict] = Field(default_factory=list)
    replace_existing: bool = False


class BulkImportResponse(BaseModel):
    resource_type: Literal["faculty", "subjects", "rooms", "batches", "slots"]
    imported_count: int
    items: list[dict]
