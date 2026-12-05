# Embedded nutrition presentation
- [x] Hide the training tabs and the trainer management menu when embedded, keeping the sheet fixed on "Ficha de treino"; 167 tests passed, build OK.
- [x] Hide the sheet picker, "Nova ficha", "Desativar esta ficha", "Excluir ficha" and "Definir como ficha atual" when embedded, showing the active sheet directly; 167 tests passed.
- [ ] Verify the embedded frame opened from nutrition with a signed-in student; external Supabase has no managed test session.

# Nutrition embedded SSO
- [x] Keep existing profile data; no new profile attributes requested.
- [x] Create service-only replay nonce storage and atomic consumption.
- [x] Implement signed-token exchange, automatic OTP login and embedded presentation.
- [x] Test token validation, access restrictions, replay and browser entry; 166 tests passed, invalid-token browser entry returns 403 with hash removed and no Google login; document CSP verified.
- [ ] Verify a real student opening the workout from nutrition after publishing (requires a nutrition-issued token).

# Exercise-specific previous performance
- [x] Match previous loads/reps only to the selected exercise across all sessions, including alternatives and substitutes.
- [x] Reproduced six failures before correction; all 136 tests passed, including real exercise cards with simulated student data; preview build OK.
- [ ] Verify authenticated workout references; external Supabase has no managed test session.

# CCG visual refinement
- [x] Replace the logo and favicon with the supplied transparent artwork, without masks.
- [x] Apply exact brand colors, light default, refined spacing and pill-shaped set controls without changing training rules.
- [x] All 126 regression tests passed; login and isolated exercise cards checked on desktop and 390/320px in both themes.
- [ ] Verify the signed-in workout screen; external Supabase has no managed test session.

# Nutrition student deep links
- [x] Resolve email/alunoId only for trainers against the loaded registered student directory and select the linked active training without changing subsequent manual selection.
- [x] Run focused workout regression tests: all 10 passed; preview build OK.
- [ ] Verify a nutrition deep link with a signed-in trainer; external Supabase has no managed test session.

# Student onboarding
- [x] Match the nutrition tutorial with seven workout-specific steps, account-scoped first-access persistence and student-only replay; avoid overlapping trainer notices.
- [x] Test tutorial navigation/persistence and verify isolated desktop/mobile presentation in both themes (1280, 390 and 320px).
- [ ] Verify first access with an authenticated student; external Supabase has no managed test session.

# Nutrition webhook
- [x] Send saved workout completions securely in the background and test payload and failure handling.
- [x] Save completions immediately and retain failed nutrition deliveries for retry after reopening.
- [x] Unify completion/history payloads for actual strength and cardio activities with the requested METs, including cardio-only automatic delivery.
- [x] Test nutrition activity mapping, separate records and cardio-only save delivery (37 targeted tests passed).
- [ ] Verify delivery with a signed-in student (external account session required).

# Brand identity update
- [x] Match nutrition-app OKLCH tokens, font weights, rounded cards and soft borders; verify login in both themes at desktop/mobile sizes and 25 workout regression tests (authenticated visual check unavailable with external Supabase).
- [x] Apply the official palette, Geom and Work Sans, and original signature.
- [x] Restyle login and workout interface without changing workout or login behavior.
- [x] Verify fonts, assets and interface rendering.

# Trainer and student update
- [x] Identify trainer account — caio.correa.goulart@gmail.com (CaioCorrea).
- [x] Enforce trainer-only editing and assign individual training sheets to students.
- [x] Apply mobile dark theme and per-set repetition targets with trainer instructions.
- [x] Replace RIR controls with previous-session performance and trainer guidance.
- [x] Add history calendar and preserve total workout volume.
- [x] Add training-sheet selection and weekly muscle-volume comparison.
- [x] Verify access restrictions and mobile workout flows; trainer save and student persistence checked with real sessions.

# Repetitions, library and student management
- [x] Fix repetitions resetting and add regression coverage.
- [x] Add trainer library and duplicate saved sheets for students.
- [x] Add complete student email list and email preregistration.
- [x] Enforce active/blocked student access in controls and stored-data permissions.
- [x] Verify trainer/student flows and blocking protection; 14 tests passed and real-session registration, duplication and blocked-write denial verified.

# Student names, individual access and flexible plans
- [x] Add trainer-only nicknames and individually scoped access changes.
- [x] Allow assigning saved sheets to enrolled emails before account confirmation.
- [x] Add light/dark choice for students and trainer.
- [x] Let trainer add and remove workout days.
- [x] Verify regression tests and live interface.

# Additional trainer
- [x] Grant verified jlgoulart@gmail.com trainer access while preserving Caio's access and verify both roles.

# Full administrator management
 
- [x] Restore and verify both administrators' full privileges.
- [x] Show workout letters only and FICHA DE TREINO presentation.
- [x] Add trainer-editable shared guidelines.
- [x] Deny blocked student login access.
- [x] Add sheet deletion and student history editing/removal.
- [x] Verify permissions and regression tests.

# Workout editing, volume and duration
- [x] Allow typed set counts and standardized muscle-group selection including glutes and calves.
- [x] Merge duplicate muscle groups in volume.
- [x] Time workouts and preserve duration in history, including resumed drafts.
- [x] Verify tests and the live workout experience.
- [x] Cardio com observação (salvo no rascunho e no histórico) e aba Volume listando todos os grupamentos padrão, incluindo Glúteos e Panturrilha

# October 2026 batch
- [x] Rest timer by timestamp; decimal loads; workout date picker
- [x] Momentary substitution; cardio-only days and post-workout cardio guidance; edit general notes in history
- [x] Trainer notices (one/all) with student modal; weekly/monthly frequency indicator
- [x] Cardio progress chart; cancel button at top; lowercase "de" in calendar month

# Primary profile and workout navigation
- [x] Open students in Perfil and show only Perfil/Treino as primary navigation.
- [x] Move trainer Perfil to the left of Treino; keep workout submenus inside Treino.
- [x] Rename the momentary substitution label to Outro exercício(descreva).
- [x] Verify navigation and preserve workout drafts when switching to Perfil.
