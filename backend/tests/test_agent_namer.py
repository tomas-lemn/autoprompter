"""Tests for backend/modules/agent_namer.py."""
import inspect

from modules import agent_namer
from modules.agent_namer import AgentNamer, normalize_agent_name


def test_normalize_agent_name_cleans_lm_output():
    assert normalize_agent_name('  "Mission Control."  ') == "Mission Control"


def test_agent_namer_initializes_without_configuration():
    program = AgentNamer()
    assert program is not None


def test_agent_namer_no_configure_calls():
    source = inspect.getsource(agent_namer)
    assert "dspy.configure(" not in source, (
        "backend/modules/agent_namer.py must not call dspy.configure() — "
        "LM configuration belongs in main.py lifespan only"
    )
