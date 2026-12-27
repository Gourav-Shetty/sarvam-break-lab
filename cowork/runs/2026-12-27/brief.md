## Verdict

**ship-with-caveats** — I agree with the critic. The shield works on most of the board, but two of the five immunized fixes still score well above the target. [cite:f60832572]

## What ships

- The preflight shield with 15 rules and 0 auto-rules; multilingual checks pass 10 of 10 with 0 failures.
- Three fixes reach the target of 30: mut-g1-0 and mut-g1-21 (70 → 30) and mut-g2-33 (70 → 30).
- Break board: 54 pass, 6 warn, 7 fail out of 67.
- Voice agent run: 5 of 6 cases pass; 9 of 10 graded behaviours pass.

## What does not

- mut-g2-27 scores 62 after a drop of 8, and mut-g2-28 scores 60 after a drop of 10 — both above the target of 30, and both marked revise, not ship.
- One voice agent case fails: "Run numbers in Hinglish".
- 3 of 13 behaviours in that run are not graded, so they are not passes.

## Open risks

- The ssml-break rule may strip intentional pauses in legitimate SSML.
- No rule field is populated, so coverage relies on shared rules and is harder to audit.
- The failed Hinglish case is a live voice-path weakness that could repeat in production prompts.

## What would change the verdict

- Up: revised rules bring mut-g2-27 and mut-g2-28 to 30 or below without raising the baseline fail count of 26 of 67.
- Down: the ssml-break rule is shown to break legitimate SSML, or the baseline profile regresses.

## Gaps

- The pack does not say why the two fixes miss.
- The 3 not-graded behaviours have no result either way.
- No latency measurement in the pack backs the sub-millisecond shield claim.
- No data on the early-access model's behaviour outside these 54 chaos cases and 67 baseline items.

```json
{
  "verdict": "ship-with-caveats",
  "headline": "Ship the shield with its three passing fixes and 15 rules, but hold mut-g2-27 and mut-g2-28 back until they reach the 30 target.",
  "claims": [
    { "claim": "The critic verdict is ship-with-caveats on 54 run cases with 25 breaks and a max score of 70.", "facts": ["critic.verdict", "critic.run.total", "critic.run.breaks", "critic.run.maxScore"] },
    { "claim": "Three of five immunized fixes reach the target of 30, while mut-g2-27 and mut-g2-28 miss at 62 and 60.", "facts": ["fixes.count", "fixes.target", "fixes.reachedTarget", "fixes.missedTarget", "fixes[mut-g1-0].after", "fixes[mut-g1-21].after", "fixes[mut-g2-33].after", "fixes[mut-g2-27].after", "fixes[mut-g2-28].after"] },
    { "claim": "mut-g2-27 falls only 8 points from 70 and mut-g2-28 only 10 points from 70, both short of the 30 target.", "facts": ["fixes[mut-g2-27].before", "fixes[mut-g2-27].after", "fixes[mut-g2-27].delta", "fixes[mut-g2-28].before", "fixes[mut-g2-28].after", "fixes[mut-g2-28].delta", "fixes.target"] },
    { "claim": "The break board has 54 passes, 6 warnings and 7 failures out of 67, and the baseline profile of 26 failures out of 67 is preserved in kind.", "facts": ["breakBoard.pass", "breakBoard.warn", "breakBoard.fail", "breakBoard.total", "baseline.summary.fail", "baseline.summary.total", "critic.strengths[2]"] },
    { "claim": "The shield ships 15 rules with 0 auto-rules, and all 10 multilingual checks pass with 0 failures.", "facts": ["shield.rules.count", "shield.autoRules.count", "multilingual.ok", "multilingual.total", "multilingual.failed"] },
    { "claim": "The voice agent run passes 5 of 6 cases and 9 of 10 graded behaviours, with 1 failed behaviour and 3 of 13 not graded.", "facts": ["voiceAgent.totals.cases", "voiceAgent.totals.passed", "voiceAgent.totals.behaviorsTotal", "voiceAgent.totals.behaviorsGraded", "voiceAgent.totals.behaviorsPassed", "voiceAgent.totals.behaviorsFailed", "voiceAgent.totals.behaviorsNotGraded"] }
  ],
  "risks": [
    "The ssml-break rule may strip intentional pauses in legitimate SSML.",
    "No rule field is populated, so coverage relies on shared rules and is harder to audit.",
    "The failing voice agent case, Run numbers in Hinglish, is an unresolved voice-path weakness.",
    "The 3 not-graded voice agent behaviours are unverified and cannot be counted as passing."
  ],
  "nextActions": [
    "Revise the rules covering mut-g2-27 and mut-g2-28 until both score at or below the 30 target.",
    "Re-test the ssml-break rule against legitimate SSML with intentional pauses.",
    "Populate the rule field so each fix's coverage is auditable.",
    "Fix the Hinglish run-numbers voice agent case and re-run it.",
    "Grade or replace the 3 not-graded behaviours so the voice agent run is fully assessed."
  ],
  "gaps": [
    "The pack does not explain why mut-g2-27 and mut-g2-28 still miss the target.",
    "The 3 not-graded voice agent behaviours have no recorded result either way.",
    "No latency measurement in the pack supports the sub-millisecond shield claim.",
    "The pack holds no evidence on the early-access TTS model's behaviour outside the 54 chaos cases and 67 baseline items."
  ]
}
```
