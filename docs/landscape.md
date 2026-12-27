# How ChaosVoice compares — the TTS red-teaming, voice-AI testing and audio-QA landscape

*Researched December 2026 from vendor pages, 2026 comparison articles and papers. Pricing and features change; links are in the last section.*

ChaosVoice sits in a gap between four mature categories: **TTS benchmarks** (is the model good?), **TTS/audio QA** (did this batch come out clean?), **voice-agent testing** (does the agent handle callers?) and **LLM red-teaming / guardrails** (is the text model safe?). None of them fuzz the *text input* of a TTS model, compile a deterministic pre-synthesis fix, prove the fix with a fresh TTS + STT pass, and gate a release with a citation-checked brief.

## 1. TTS benchmarks and leaderboards

| Project | Does well | Lacks vs ChaosVoice |
|---|---|---|
| TTS Arena / TTS Arena V2 (Hugging Face) | Blind pairwise human votes, Elo leaderboard | Preference only; no failure diagnosis, no adversarial inputs, no fix |
| Artificial Analysis Speech Arena / TTS Leaderboard / Speech Agent Arena | Commercial blind arenas, Elo by provider/voice | Ranks models; never says which input breaks them |
| Open TTS Leaderboard (HF) | Open multilingual TTS + voice-cloning comparison | No adversarial suite, no shield |
| TTSDS2 (ICLR 2026 oral) | Distribution-based quality metric, 14 languages, validated on 11,000+ MOS ratings | Quality distribution only; no failure modes, no fixes |
| EmergentTTS-Eval (NeurIPS 2025) | Six hard scenarios (emotions, paralinguistics, foreign words, syntactic complexity), model-as-judge | Model quality, not markup/adversarial input robustness |
| Seed-TTS-eval (ByteDance) | Objective test set + WER/speaker-similarity scripts | Benchmark only |
| Inworld TTS Open Evaluation Toolkit | Reproducible offline eval: WER/CER, hallucination heuristics, duration, clipping, loudness, NISQA, ECAPA, thresholds, HTML report, provenance | Output-side only; no adversarial generation, no fix, no multi-product pass |
| VERSA (NAACL 2025) | 90+ metrics (MOS, speaker similarity, intelligibility, spectral) | Python/GPU library; no UI, batch manager, alerting or fix |
| UTMOS / SpeechMOS | Fast neural MOS prediction | One number per file; misses hallucination/truncation |
| NISQA / DNSMOS / SQUIM | Reference-less quality/intelligibility metrics | Output quality only |
| PESQ / STOI (ITU) | Telephony quality/intelligibility standards | Need a reference; unusable for generated speech without ground truth |
| Voice of India TTS Arena | Human-preference Elo across Indian languages; STT WER across 15 languages | Preference only; no adversarial testing, no fix |
| Sarvam Bulbul V3 benchmarks (vendor) | General + telephony eval dataset; Indic TTS vs ElevenLabs/Cartesia with 44,000+ human votes | Vendor-published; no adversarial fuzzing |
| AudioBench / VoiceBench / AIR-Bench / MMAU | Audio-language-model understanding/reasoning benchmarks | Not TTS input robustness |
| τ-voice (Sierra) | 278 grounded customer-service tasks for real-time voice agents | Agent task benchmark, not TTS input |

## 2. TTS / audio QA for production

| Project | Does well | Lacks |
|---|---|---|
| TTSAudit | Batch up to 500 files; per-file anomaly report: voice drift, garbled speech, truncation, hallucination, pacing, silence gaps, script accuracy, pronunciation; flags link to timestamps | Output-side only; no adversarial input generation, no fix, no release brief |
| onepin.ai | Automated TTS QA: pronunciation accuracy, UTMOS, format compliance, model-version integrity, golden clips + deltas | Output QA only |
| Alocai Audio QA | Voiceover batch QA | Output QA only |
| Auphonic / Adobe Podcast Enhance / Descript / Cleanvoice / Krisp | Loudness, noise, cleanup, transcript editing | Not QA — they polish files; no drift/hallucination checks |
| Ollang | QA for AI dubs: checklists, metrics, defect triage | Dubbing QA only |
| Papercup / Deepdub / Camb.ai | AI dubbing with human QA layers | Not testing tools |
| ACX requirements | Audiobook technical compliance (RMS, peak, noise floor, bitrate) | Manual/automated scanners only |
| tts-audiobook-tool (GitHub) | Audiobook creation across many TTS models | Creation, not QA |

## 3. Voice-agent testing and simulation

| Project | Does well | Lacks |
|---|---|---|
| Hamming | Voice-native framework: TTFA/latency percentiles, WER, barge-in, background noise, telephony, compliance, load, red-team adversarial testing, 50+ metrics | Many benchmarks vendor-authored; pricing opaque; no TTS-input shield/fix, no release brief |
| Coval | Simulation-first QA: latency, interruption, sentiment, call resolution, audio quality, LLM judges, OTel traces; $100–$4,500/mo | Audio benchmark detail thinner than Hamming; no adversarial TTS input, no fix |
| Cekura (ex-Vocera) | Broad QA: transcription accuracy, tool calls, interruptions, sentiment, latency, IVR navigation, bias/toxicity, jailbreak red-teaming; $30/user/mo | Much public evidence self-authored; no TTS input fuzzing/shield |
| Roark | Production-first observability + replay into test suites; 40+ metrics, 64+ emotions, speaker ID | Production monitoring; no pre-synthesis input testing |
| Bluejay | Simulation + observability; 70+ metrics incl. predicted WER, latency P50–P99, audio-quality scoring; $0–$1,000/mo tiers | No TTS input adversarial testing/fix |
| LangWatch | Open-source voice agent QA; simulated callers (personas, voices, noise, phone quality); 7 platforms; pytest/Vitest | No dedicated audio metrics; no TTS input |
| Braintrust | LLM eval + audio trace support, dataset/experiment management | Not voice-native: no telephony simulation, barge-in or latency benchmarking |
| Cyara | Enterprise CX assurance incumbent; Botium + AI Trust; functional/regression/load, FactCheck, bias/safety, GDPR | Heavy, sales-led; no TTS input |
| Evalion | Three-layer testing (text, voice, hybrid human review), adversarial personas, golden datasets | Pricing opacity; early stage |
| SuperBryn | Production observability + self-improvement loop; STT/LLM/TTS pipeline tracing | Very early stage; no pre-synthesis testing |
| TestZeus | Agentic testing for Salesforce Agentforce | Not voice-pipeline: no WER, latency, barge-in, telephony |
| Tuner | Production observability only | Observability-only scope |
| Noveum / Robonito / Veris AI / Evalgent / VSpec Studio | Voice agent testing, simulation, guardrail tuning | Simulation/QA focus; no TTS input fuzzing/shield |
| ElevenLabs Agent Testing | Simulation testing, multi-turn simulated user | Own platform only; no TTS input robustness |
| Vapi Evals / Simulations | Evals for decisions, simulations for outcomes | Vapi-centric |
| Retell Simulation Testing Suite | Chat/voice simulation, transcription checks | Retell-centric |
| LiveKit Agent Simulations / Evals | pytest/Vitest, 8 built-in judges, audio simulations on LiveKit Cloud | Judges grade text; LiveKit-only |
| Pipecat Evals | YAML scenarios, latency budgets, barge-in checks, local judge | Judges grade transcripts; Pipecat-only |
| DeepEval | Audio-native scoring (naturalness, intelligibility, consistency, glitches), timing, transcription accuracy, simulated callers, 5 stacks, pytest/CI | No TTS input adversarial fuzzing/shield, no release brief |
| ServiceNow EVA | Speech-fidelity audio judge (beta), turn-taking/latency, enterprise scenarios | Research benchmark; fixed scenarios |

## 4. LLM / AI red-teaming and security testing

| Project | Does well | Lacks |
|---|---|---|
| Garak (NVIDIA) | Open-source LLM vulnerability scanner; probes; HTML/JSONL reports | Text/LLM probes; no TTS input or audio pipeline; no fix |
| PyRIT (Microsoft) | Risk-identification toolkit, orchestrators, CoPyRIT browser UI | No TTS-specific probes; no compiled shield |
| Promptfoo | Prompt eval + red team; CI/GitHub Actions PR before/after; web viewer | Text-centric; no TTS/SSML; no deterministic fix |
| Giskard | Open-source testing incl. Checks (groundedness), RAG checks | LLM/RAG focus |
| DeepTeam (Confident AI) | Red-teaming framework | Text/LLM |
| Mindgard | AI security testing (evasion, extraction, poisoning) | Not TTS input |
| HiddenLayer | AI security platform (model scanning, runtime) | Not TTS text |
| Lakera | AI security (Guard + red teaming) | Text/LLM |
| Robust Intelligence (Cisco) | AI risk/validation | Text/LLM |
| Protect AI | AI security (LLM Guard, Guardian) | Text/LLM |
| CalypsoAI | AI security / inference firewall | Text/LLM |
| Prompt Security | Prompt-injection protection | Text/LLM |
| Pillar Security / Noma Security / Aim Security / Operant AI / Zenity / Witness AI | AI agent security posture/runtime | Not TTS input |
| Arthur / Fiddler / Patronus AI / Galileo / Arize | LLM observability, evals, guardrails | Not TTS |
| LangSmith / Langfuse / Braintrust | LLM observability/evals | Not TTS input |
| Confident AI / DeepEval / Ragas / TruLens | LLM eval frameworks | Not TTS input |
| Inspect AI (UK AISI) | Eval framework | Not TTS |
| OpenAI Evals / EleutherAI lm-evaluation-harness / HELM | General LLM evals | Not TTS |
| HarmBench / JailbreakBench / AdvBench / StrongREJECT / AgentHarm / CyberSecEval | Safety/jailbreak benchmarks | Text/agent, not TTS input |
| Speech Robust Bench (ICLR 2025) | ASR robustness benchmark | ASR, not TTS |
| Adversarial-Audio-Attack (Repello AI) | Adversarial audio attacks on Whisper/Wav2Vec2 | STT attacks, not TTS input/fix |
| AntiFake (CCS 2023) | Adversarial audio to prevent unauthorized speech synthesis | Voice-cloning protection, not TTS input QA |
| Jailbreak-AudioBench (NeurIPS 2025) | First audio-LLM jailbreak benchmark | Safety of audio LLMs, not TTS markup robustness/fix |
| AudioJailbreak (ACL 2026) | Open audio-LLM jailbreak benchmark | Same |
| AudioHijack | Audio prompt-injection threat | Attack demo, not a shield |
| Audio injection attacks on LALMs (EMNLP 2025) | Robustness benchmark for audio injection | Research benchmark |
| Hijacking LALMs via imperceptible auditory prompt injection (arXiv 2604.14604) | Attack research | Not a product |
| Interspeech 2025 "Defending speech-enabled LLMs…" | Defense research | Not TTS input |
| Promptfoo LLM Security DB | Vulnerability DB (inaudible ultrasonic jailbreak, GPT-4o voice jailbreak) | DB only |

## 5. Guardrails and input sanitization

| Project | Does well | Lacks |
|---|---|---|
| Lakera Guard | Real-time detection API (prompt injection, PII, content) | Text/LLM; not TTS markup; no compiled proof |
| NeMo Guardrails (NVIDIA) | Programmable dialog/flow guardrails (Colang) | LLM conversation, not TTS input |
| LLM Guard (Protect AI) | 15+ input/output scanners (injection, PII, toxicity…) | Text/LLM |
| Guardrails AI | Validation framework + hub validators | Text/LLM |
| Rebuff | Prompt-injection detector (heuristics + LLM) | Text |
| Azure AI Content Safety Prompt Shields | Commercial prompt injection/jailbreak detection | Text |
| Llama Guard / Prompt Guard (Meta) | Safety classifiers | Text |
| OpenAI Moderation | Content moderation | Text |
| Pangea / WhyLabs LangKit / Invariant Labs | Guardrails/monitoring | Text |
| Prompt Security / Robust Intelligence / CalypsoAI / HiddenLayer / Arthur Shield / Fiddler Guardrails / Patronus | Enterprise guardrails | Text/LLM |
| Voice-specific guardrails (Dilr.ai, Veris AI, Regal, Bland compliance) | Output guardrails/compliance for voice agents | Conversation-level; not TTS text input |

## 6. TTS text preprocessing, SSML and normalization

| Project | Does well | Lacks |
|---|---|---|
| SSMD (Speech Synthesis Markdown) | Markdown-like syntax → SSML | Authoring, not sanitizing/validating model behavior |
| W3C SSML / Azure / Google / AWS SSML docs & validators | Spec + provider validation | Provider-specific; no adversarial testing |
| Gladia normalization | Text normalization pipeline (contractions, symbols, fillers) | ASR-oriented; not TTS robustness |
| NeMo Text Normalization (NVIDIA) | TN for TTS training/inference | Normalization only |
| Apple PolyNorm | Few-shot LLM text normalization for TTS | Research |
| VietNormalizer | Vietnamese TN library | Language-specific |
| num2words / inflect | Number/word conversion | Library only |
| DOMPurify / sanitize-html / Bleach | HTML/XSS sanitizers | Generic HTML; not TTS-aware (no SSML/tag/INR/Devanagari handling) |
| markdown-it / remark | Markdown parsing | Not TTS-aware |

## 7. Audio deepfake detection and voice trust

| Project | Does well | Lacks |
|---|---|---|
| Reality Defender | Deepfake detection (audio/video/images), AI caller detection | Detection, not TTS input robustness |
| Pindrop | Deepfake/fraud detection for calls | Detection |
| Resemble Detect | Deepfake detection (up to 98%) | Detection |
| ElevenLabs AI Speech Classifier | Classifies AI-generated speech | Detection |
| Loccus | Deepfake detection collaboration | Detection |
| Hive / Deepware / DuckDuckGoose / GetReal Labs / McAfee Deepfake Detector | Deepfake detection | Detection |

## 8. IVR / CX test automation incumbents

| Project | Does well | Lacks |
|---|---|---|
| Cyara | IVR/CX testing, Botium, AI Trust | Enterprise, sales-led; no TTS input |
| Hammer (Empirix → Infovista VistaCX) | IVR test automation, voice QA | Telephony flow testing |
| Klearcom | IVR/voice testing | Flow testing |
| Spearline | Voice quality/testing | Network quality |
| TestMu AI (LambdaTest) IVR testing | IVR test automation | Flow testing |
| NuBot | IVR automation testing | Flow testing |

## The pattern: what every one of them lacks

1. **Output-side, not input-side.** Benchmarks and QA tools measure generated audio (MOS, WER, drift, artifacts). Nobody fuzzes the *text input* to discover what breaks the model and then compiles a fix.
2. **No deterministic pre-synthesis shield.** Guardrails are LLM/text-LLM detectors; TTS preprocessing is normalization. None ship a sub-millisecond, rule-compiled, golden-set-validated shield in front of the TTS call.
3. **No proof loop.** Nobody proves a fix with a fresh before/after TTS + STT pass and a score drop.
4. **No release gate.** Voice-agent testers give dashboards and pass/fail metrics; none produce a citation-checked ship/no-ship brief.
5. **No multi-product ecosystem pass.** No one runs one trap across TTS, STT, translate, OCR, dubbing, critic, voice agent and a release-readiness teammate.
6. **Indic / code-mix gap.** Arenas measure preference in Indian languages; no adversarial Indic/Hinglish TTS suite exists.
7. **Cost and access.** Most are SaaS ($100–$4,500/mo, enterprise sales); the open-source ones are libraries or benchmarks, not an end-to-end loop.

## What ChaosVoice lacks vs the landscape (honest scope)

- **Human preference at scale** — TTS Arena, TTSDS2 and voiceofindia.ai have thousands of votes; ChaosVoice has none. Its human signal is the Break Board spot-check (4 confirmed, 1 rejected).
- **Production observability** — Roark, Hamming, Coval, LangWatch and Braintrust monitor live calls. ChaosVoice's telemetry is local-only: the Lab shows in-memory `/v1/audio/speech` proxy counts, rules applied and shield-time p50/p95 (`/api/metrics`).
- **Simulated caller conversations at scale** — Coval, Hamming, Cekura, ElevenLabs/Vapi/Retell and LiveKit. ChaosVoice has one 6-case Voice Agents regression suite (5/6 cases, 9 behaviours passed, 1 failed, 3 not graded).
- **Telephony, barge-in, latency percentiles** — Hamming, Coval, Cyara. ChaosVoice reports TTS-call latency p50/p95/max for the 67-case suite and the Bulbul v4 Flash baseline, not live-call latency.
- **Batch output QA** — TTSAudit, onepin.ai, Inworld's toolkit, VERSA. ChaosVoice's oracles (WER, clipping, silence, stalls, duration) run per case inside the suite, not as a folder-scanning QA product.
- **Deepfake / voice-clone detection** — Reality Defender, Pindrop, Resemble. Out of scope.
- **Coverage limits** — 67 Break Board cases, 1 early-access model + 1 public baseline, 10 Indian languages, 5 pre-immunized fixes, 0 auto rules; no streaming; no semantic/audio-level attacks; no CI integration for arbitrary providers; no multi-tenant SaaS; no SOC 2.
- **Voice-agent jailbreak depth** — the 6-case regression is not Jailbreak-AudioBench-scale.

## Where ChaosVoice is genuinely alone

**Adversarial input-side fuzzing for TTS + a compiled deterministic pre-synthesis shield + before/after proof + a citation-checked release brief + an 11-product ecosystem pass + 10 Indic languages.** Nothing in the projects above does that combination — the closest neighbours each cover one slice (Garak/PyRIT for text red-teaming, TTSAudit/Inworld for output QA, Hamming/Coval for voice-agent simulation, Lakera/NeMo for text guardrails).

## Sources

- Speechmatics — *De-risk your voice agent: the 11 best voice agent testing platforms in 2026* (May 2026): https://www.speechmatics.com/company/articles-and-news/de-risk-your-voice-agent-11-best-voice-agent-testing-platforms
- DeepEval — *Top 5 Open-Source Voice AI Evaluation Tools in 2026*: https://deepeval.com/blog/top-5-open-source-voice-ai-evaluation-tools
- TTSAudit — *Best Text-to-Speech QA Tools in 2026* and *AI Audiobook QA Checklist*: https://ttsaudit.com/blog/best-tts-qa-tools-2026 · https://ttsaudit.com/blog/ai-narration-qa-audiobooks
- onepin.ai — *TTS Quality Assurance* (Jul 2026): https://onepin.ai/blog/tts-quality-evaluation-automated-qa-2026
- Jailbreaks FYI — *LLM Red Teaming Tools Compared* (Dec 2026): https://jailbreaks.fyi/posts/best-ai-red-teaming-tools-for-llms/
- Inworld — *TTS Open Evaluation Toolkit*: https://github.com/inworld-ai/open-tts-eval
- EmergentTTS-Eval: https://arxiv.org/abs/2505.23009 · TTSDS2: https://iclr.cc/virtual/2026/oral/10006909
- Jailbreak-AudioBench: https://arxiv.org/html/2501.13772v4 · AudioJailbreak: https://github.com/mbzuai-nlp/AudioJailbreak
- Audio injection attacks on LALMs: https://arxiv.org/html/2505.19598v2 · Speech Robust Bench: https://proceedings.iclr.cc/paper_files/paper/2025/file/605e02ae04cba1ebf6a08206299e76b9-Paper-Conference.pdf
- τ-voice (Sierra): https://sierra.ai/blog/tau-voice-benchmarking-real-time-voice-agents-on-real-world-tasks
- Voice of India: https://voiceofindia.ai/ · *Preferences of a Voice-First Nation*: https://arxiv.org/html/2604.21481v2
- Artificial Analysis Speech Arena: https://artificialanalysis.ai/text-to-speech/arena · TTS Arena: https://huggingface.co/spaces/TTS-AGI/TTS-Arena-V2
- Sarvam Bulbul V3: https://www.sarvam.ai/blogs/bulbul-v3
- ElevenLabs Agent Testing: https://elevenlabs.io/docs/eleven-agents/customization/agent-testing · Vapi voice testing: https://docs.vapi.ai/test/voice-testing · Retell Simulation Testing Suite: https://www.retellai.com/simulation-testing-suite · LiveKit Agent Evals: https://docs.livekit.io/testing/evals/
- AssemblyAI — *Prompt injection in voice agents*: https://www.assemblyai.com/blog/prompt-injection-voice-agents
