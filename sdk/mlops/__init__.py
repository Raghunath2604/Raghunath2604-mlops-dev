"""Convenience alias exporting mlops_dev for snippets importing `mlops` directly."""

from mlops_dev import *  # noqa: F401,F403
from mlops_dev import Client, __version__
from mlops_dev.agent import MLOpsAgent, detect_hardware_profile

__all__ = ["Client", "MLOpsAgent", "detect_hardware_profile", "__version__"]
