"""AutoPrompter DSPy module.

Notebook-sync protocol: developer copies the stable AutoPrompter class from
notebooks/autoprompter.ipynb into this file after notebook-side optimization.
This module is configuration-agnostic — no dspy.configure() calls.
LM is configured externally in main.py lifespan.

Phase 1 placeholder — implemented in Phase 2.
"""
import dspy


class AutoPrompterSignature(dspy.Signature):
    """Generate an optimized agent prompt from a high-level intention.

    Phase 2 placeholder — signature fields filled in after notebook review.
    """

    intention: str = dspy.InputField(desc="What the agent should do")
    agent_prompt: str = dspy.OutputField(desc="Optimized prompt for the agent")


class AutoPrompter(dspy.Module):
    """DSPy module that generates optimized agent prompts.

    Phase 2 placeholder — ChainOfThought and optimization wired in Phase 2.
    Configuration-agnostic: LM configuration belongs in main.py lifespan only.
    """

    def __init__(self) -> None:
        super().__init__()
        # TODO Phase 2: replace with compiled/optimized predictor
        self.generate = dspy.ChainOfThought(AutoPrompterSignature)

    def forward(self, intention: str) -> dspy.Prediction:
        # TODO Phase 2: implement full forward pass
        return self.generate(intention=intention)
