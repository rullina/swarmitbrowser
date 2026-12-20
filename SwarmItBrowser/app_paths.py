"""Locate app assets in a source checkout or beside the packaged executable."""
from pathlib import Path
import sys

APP_DIR = (Path(sys.executable) if getattr(sys, "frozen", False) else Path(__file__)).resolve().parent
