"""Sunstone Automated College Timetable and Resource Scheduling System."""

import os
import sys

# Avoid Windows Application Control blocks on unsigned local SQLAlchemy Cython DLLs
if sys.platform == "win32":
    os.environ.setdefault("DISABLE_SQLALCHEMY_CEXT", "1")
