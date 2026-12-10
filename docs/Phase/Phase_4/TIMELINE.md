# ReviseAI — Phase 4: Learning, RAG & Revision Engine

# Development Timeline

> This file records meaningful development activity during Phase 4.
>
> Do not create entries for trivial changes.
>
> Each entry should accurately describe what was actually changed and tested.

---

# Timeline Entries

## Date: 11 September 2026

### Time: Current verification session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4A: Study Material Upload Implementation

**Changes Made:**
- Created `StudyMaterial` mongoose model tracking user hierarchy (`userId`, `subjectId`, `unitId`, `topicId`), metadata, and processing states.
- Implemented `cloudinaryService` for uploading and deleting files directly from memory buffers.
- Implemented `studyMaterialService` for business logic (hierarchy ownership validation across subjects, units, topics) and CRUD operations.
- Implemented `studyMaterialController` and protected routes in `studyMaterialRoutes.js`.
- Integrated `multer` memory storage for parsing multipart requests up to 10MB.
- Integrated Cloudinary environment variables.
- Created `MaterialUpload` and `MaterialList` frontend components.
- Integrated the new upload and list components into `SubjectWorkspace`, `UnitDetail`, and `TopicDetail` workspaces.
- Marked Phase 4A tasks as completed in `TASKDONE.md`.

**Files Created:**
- `server/src/models/StudyMaterial.js`
- `server/src/services/cloudinaryService.js`
- `server/src/services/studyMaterialService.js`
- `server/src/controllers/studyMaterialController.js`
- `server/src/routes/studyMaterialRoutes.js`
- `client/src/components/MaterialUpload/MaterialUpload.jsx`
- `client/src/components/MaterialUpload/MaterialUpload.module.css`
- `client/src/components/MaterialList/MaterialList.jsx`
- `client/src/components/MaterialList/MaterialList.module.css`

**Files Modified:**
- `server/src/app.js`
- `server/.env.example`
- `client/src/pages/SubjectWorkspace/SubjectWorkspace.jsx`
- `client/src/pages/UnitDetail/UnitDetail.jsx`
- `client/src/pages/TopicDetail/TopicDetail.jsx`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Checked server syntax using `node --check`.
- Ran frontend build successfully.
- Cross-user file access checks implemented in backend logic.

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4B: Document Processing Architecture (Task B1)

**Changes Made:**
- Created `DocumentChunk` schema to store processed text chunks.
- Established the central `documentProcessingService` orchestrator that routes files to the appropriate extractors and chunks the text.
- Defined skeleton contracts in `documentExtractors.js` and `textProcessing.js` for other team members to plug their implementations into.
- Updated `studyMaterialService.js` to automatically trigger the asynchronous processing pipeline after a successful file upload.
- Verified server syntax.
- Marked architecture tasks as completed in `TASKDONE.md`.

**Files Created:**
- `server/src/models/DocumentChunk.js`
- `server/src/services/documentProcessingService.js`
- `server/src/services/documentExtractors.js`
- `server/src/services/textProcessing.js`

**Files Modified:**
- `server/src/services/studyMaterialService.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Anukool Negi

**Task Worked On:**
Phase 4B: Text Extraction (AN1: PDF, AN2: DOCX, AN3: TXT) & Document Processing Pipeline Integration

**Changes Made:**
- Implemented `extractPdfText` in `documentExtractors.js` using `pdf-parse` with page tracking and error handling.
- Implemented `extractDocxText` in `documentExtractors.js` using `mammoth` for text extraction from `.docx` files.
- Implemented `extractTxtText` in `documentExtractors.js` with UTF-8 decoding and BOM removal.
- Implemented `performOcrFallback` in `documentExtractors.js` using `pdf-to-img` and `tesseract.js` for scanned PDF pages.
- Implemented `cleanText` in `textProcessing.js` for control char removal, hyphenation repairs, whitespace normalization, and line break cleanup.
- Implemented `chunkText` in `textProcessing.js` for paragraph/sentence aware chunking (~500 token target, ~100 token overlap) with `pageStart`/`pageEnd` metadata preservation.
- Enhanced `documentProcessingService.js` orchestrator with buffer resolution from `material.fileUrl` (retry safety), progress updates, and idempotent `DocumentChunk` database persistence.
- Added `POST /api/materials/:materialId/retry` route and controller action.
- Updated `MaterialList.jsx` and `MaterialList.module.css` with processing status steps, progress bar, real-time polling, and Retry action button.
- Added test suite `server/tests/document_processing.test.js`.

**Files Created:**
- `server/tests/document_processing.test.js`

**Files Modified:**
- `server/src/services/documentExtractors.js`
- `server/src/services/textProcessing.js`
- `server/src/services/documentProcessingService.js`
- `server/src/services/studyMaterialService.js`
- `server/src/controllers/studyMaterialController.js`
- `server/src/routes/studyMaterialRoutes.js`
- `client/src/components/MaterialList/MaterialList.jsx`
- `client/src/components/MaterialList/MaterialList.module.css`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Checked backend syntax via `node --check`.
- Ran unit test suite `node tests/document_processing.test.js` (all tests passed).
- Built frontend production assets via `npm run build` (build succeeded).

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4B: Text Processing Improvements (A1: Cleaning, A2: DocumentChunk, A3: Chunking)

**Changes Made:**
- Refined `cleanText` to normalize whitespace and line breaks, preserve paragraph and heading structure, remove repeated headers/footers, and filter obvious OCR noise.
- Updated `chunkText` to accept metadata, preserve paragraph and sentence boundaries, split oversized paragraphs at word boundaries when needed, maintain bounded overlap, and assign sequential `chunkIndex` values.
- Added the compound `materialId` and `chunkIndex` index to `DocumentChunk`.
- Kept extraction, OCR, orchestration, upload behavior, and database persistence flow unchanged.

**Files Created:**
- None. Existing Phase 4B text-processing and model files were updated.

**Files Modified:**
- `server/src/services/textProcessing.js`
- `server/src/models/DocumentChunk.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/document_processing.test.js` successfully.
- Verified metadata propagation and sequential chunk indexes.
- Verified oversized paragraphs remain within the configured chunk size.
- Checked diagnostics and whitespace with no errors.

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4B: A1/A3 Responsibility Separation

**Changes Made:**
- Moved the existing text cleaning implementation to `server/src/utils/textCleaner.js`.
- Moved the existing chunking and token estimation implementation to `server/src/services/chunkingService.js`.
- Reduced `server/src/services/textProcessing.js` to backward-compatible re-exports only.
- Updated `documentProcessingService.js` to import cleaning and chunking from their dedicated modules.
- Preserved `DocumentChunk.js` without changes because its schema and indexes were already correct.

**Files Created:**
- `server/src/utils/textCleaner.js`
- `server/src/services/chunkingService.js`

**Files Modified:**
- `server/src/services/textProcessing.js`
- `server/src/services/documentProcessingService.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/document_processing.test.js` successfully.
- Passed syntax checks for all refactored modules.
- Verified the direct `cleanText()` to `chunkText()` flow and metadata propagation.
- Confirmed no cleaning or chunking implementation remains in `textProcessing.js`.

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4B: A1/A3 Failed-Test Corrections

**Changes Made:**
- Updated `cleanText()` to join broken lowercase continuation lines while preserving headings and punctuated lines.
- Improved OCR noise handling by removing excessive symbol runs and standalone garbage tokens.
- Reworked `chunkText()` from character-based sizing to paragraph and sentence-aware word-based chunking.
- Added undersized-chunk merging and controlled 60-word overlap between adjacent chunks.
- Preserved sequential indexes, metadata propagation, sentence safety, and paragraph boundaries.

**Files Created:**
- None.

**Files Modified:**
- `server/src/utils/textCleaner.js`
- `server/src/services/chunkingService.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/document_processing.test.js` successfully.
- Verified broken-line joining and OCR noise removal with the strict A1 sample.
- Verified A3 chunks remain within 300–800 words with overlap and metadata.
- Verified sequential chunk indexes and no diagnostics in the modified files.



## Date: 14 September 2026

### Time: Current session

### Team Member Name: Anshul Gusain

**Task Worked On:**
Phase 4B: Document Processing UI (Task AS1)

**Changes Made:**
- Enhanced `MaterialList.jsx` to incorporate the 4-stage document processing pipeline visualization (`File uploaded` -> `Text extraction` -> `Preparing content` -> `Finalizing`).
- Added real-time processing feedback with animated pulse dots, progress percentages, and reassuring background UX messaging.
- Added completed state visual indicators ("Document processed successfully!") showing the material as ready for upcoming Phase 4 features.
- Added failed state handling with detailed error messaging and inline retry functionality.
- Updated `MaterialList.module.css` with responsive styling, stepper step dots, progress tracks, and clean color tokens matching ReviseAI design system.
- Expanded `server/tests/document_processing.test.js` with comprehensive test cases.
- Marked Task AS1 as completed in `TASKDONE.md`.

**Files Created:**
- None.

**Files Modified:**
- `client/src/components/MaterialList/MaterialList.jsx`
- `client/src/components/MaterialList/MaterialList.module.css`
- `server/tests/document_processing.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/document_processing.test.js` (all 6 test suites passed).
- Built client production assets via `npm run build` with 0 errors.
- Verified state rendering for 'uploaded', 'processing', 'completed', and 'failed' states.
## Date: 14 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4: Bugfix - AI Subject Extraction JSON parsing errors

**Changes Made:**
- Updated `aiSubjectService.js` to utilize Gemini's native `responseSchema` property inside `generationConfig`.
- Enforced strict JSON structure matching the required schema to prevent "Expected ',' or ']'" syntax errors from the LLM.
- Eliminated reliance on manual JSON fallback parsing.

**Files Created:**
- None.

**Files Modified:**
- `server/src/services/aiSubjectService.js`

**Testing Performed:**
- Verified syntax correctness.
- Ensured malformed JSON errors from the AI model are prevented directly at the generation level.

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4B: A4 Processing Status & Error Handling

**Changes Made:**
- Added `processDocument(materialId)` to the existing `documentProcessingService.js` orchestration layer.
- Preserved the `uploaded` -> `processing` -> `completed` lifecycle and marked failures as `failed` with `processingError`.
- Added idempotent no-op behavior for completed materials and retry support for failed materials.
- Prevented duplicate concurrent processing when a material is already `processing`.
- Added ordered bulk chunk insertion after cleaning and chunking complete.
- Added cleanup of partially inserted chunks before persisting the failed state.
- Preserved `processStudyMaterial` as a compatibility alias for existing upload and retry flows.
- Left A1 cleaner, A2 model, and A3 chunking implementations unchanged.

**Files Created:**
- None. The existing processing service was extended.

**Files Modified:**
- `server/src/services/documentProcessingService.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/document_processing.test.js` successfully.
- Passed syntax and diagnostics checks for the processing service.
- Confirmed the change scope excluded A1, A2, and A3 implementation files.

## Date: 14 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Task B3 — Complete Document Processing Pipeline

**Changes Made:**
- Finalized and verified the central integration within `documentProcessingService.js`.
- Connected AN1-3 text extractions, B2 OCR fallback, A1 text cleaning, A3 text chunking, and A2 DocumentChunk schema insertion into one continuous `processDocument` flow.
- Verified that the system safely processes PDFs, DOCX, and TXT files, triggering OCR dynamically only when standard extraction produces insufficient text.
- Formally completed Phase 4B per specification, strictly avoiding Phase 4C RAG/Embedding scope.

**Files Created:**
- None.

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/document_processing.test.js` assuring end-to-end extraction and chunk storage without errors.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4C-1 — Embedding Service Foundation

**Changes Made:**
- Installed `@xenova/transformers` (v3.x) as a local embedding dependency — no external API, no Gemini.
- Created `server/src/services/embeddingService.js` as a singleton abstraction over the `Xenova/all-MiniLM-L6-v2` model.
- Implemented `generateEmbedding(text) → number[]` using mean pooling and L2 normalization to produce cosine-similarity-ready vectors.
- The service is isolated behind a clean interface so the underlying model can be swapped later without modifying any callers.
- Created `server/tests/embeddingService.test.js` to verify end-to-end embedding generation.

**Files Created:**
- `server/src/services/embeddingService.js`
- `server/tests/embeddingService.test.js`

**Files Modified:**
- `server/package.json` (added `@xenova/transformers` dependency)
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/embeddingService.test.js` — test passed.
- Confirmed model initialized: `Xenova/all-MiniLM-L6-v2`.
- Confirmed output vector dimension is exactly **384**.
- Confirmed output is a standard JavaScript `number[]` array.
- Confirmed embedding generated in ~7693ms on first call (model warm-up), subsequent calls will be faster.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4C-2: Qdrant Setup & Vector Collection

**Implementation Completed:**
- Added the official `@qdrant/js-client-rest` dependency.
- Created the dedicated `server/src/services/qdrantService.js` module.
- Added environment-based configuration for `QDRANT_URL`, `QDRANT_API_KEY`, and `QDRANT_COLLECTION_NAME`.
- Defined the `reviseai_document_chunks` collection with 384-dimensional Cosine vectors.
- Implemented reusable Qdrant initialization and collection-existence checks.
- Implemented safe collection creation that does not recreate an existing collection.
- Implemented basic vector upsert with the required user, subject, material, chunk, and page metadata payload.
- Added validation for vector dimension and finite numeric values.
- Added `server/tests/qdrantService.test.js` for isolated infrastructure verification.

**Files Created:**
- `server/src/services/qdrantService.js`
- `server/tests/qdrantService.test.js`

**Files Modified:**
- `server/package.json`
- `server/package-lock.json`
- `server/.env.example`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Scope Boundaries:**
- No retry logic, idempotency strategy, embedding logic, semantic search, RAG, or document-processing integration was implemented.
- Live Qdrant verification remains pending until `QDRANT_URL` and `QDRANT_API_KEY` are configured.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Anshul Gusain

**Task Worked On:**
Phase 4C-4: Vector Metadata & Source Mapping

**Changes Made:**
- Created `server/src/services/vectorMetadataService.js` to establish source-mapping and vector metadata handling for Phase 4C.
- Implemented `buildVectorPayload` to build standardized Qdrant payload schemas preserving complete hierarchical source tracing (`userId`, `subjectId`, `unitId`, `topicId`, `materialId`, `chunkId`, `chunkIndex`, `pageStart`, `pageEnd`).
- Implemented `validateVectorPayload` to enforce mandatory fields (`userId`, `subjectId`, `materialId`, `chunkId`, `chunkIndex`) and valid page bounds (`pageStart`, `pageEnd`).
- Implemented `mapVectorToSource` and `hydrateSourceMapping` to link vector search hits back to `DocumentChunk`, `StudyMaterial`, and hierarchical subject/unit/topic context.
- Implemented `resolveSourceChain` with strict `userId` ownership validation to prevent cross-user vector leakage.
- Implemented `formatSourceCitation` for human-readable RAG attribution (e.g. `[Material Title, pp. 3-4, Chunk #2]`).
- Updated `server/src/services/qdrantService.js` to reuse `buildVectorPayload` for unified payload extraction and validation.
- Created `server/tests/vectorMetadataService.test.js` covering payload extraction, schema validation, citation generation, model hydration, and user isolation.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4C-7

**Description:**
Implemented idempotent vector indexing with retry-safe Qdrant integration and added strict test coverage.

**Changes Made:**
- Added the stable vector identity contract `hash(materialId + chunkId + chunkIndex)` so the same DocumentChunk updates the same Qdrant point instead of producing duplicates on rerun.
- Kept Qdrant writes in UPSERT mode and ensured reprocessing revises existing vectors without deleting or duplicating MongoDB chunk records.
- Added bounded retry handling for transient Qdrant failures with a short exponential backoff and strict max retry count.
- Ensured invalid vector length and connection failures raise structured errors instead of being silently discarded.
- Preserved `DocumentChunk` integrity during partial failures and recorded meaningful failure metadata without deleting the source chunk.
- Updated the material status to a safe partial-failure state when a chunk batch fails indexing, rather than corrupting the source-of-truth MongoDB data.
- Kept the changes limited to the reliability layer and did not modify the embedding logic or search scope.

**Files Created:**
- `server/tests/qdrantService.test.js`
- `server/tests/chunkEmbeddingPipeline.test.js`
- `server/tests/chunkEmbeddingPipeline.real.test.js`

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Status:**
Completed.

**Testing Performed:**
- Ran `node tests/qdrantService.test.js` — passed.
- Ran `node tests/chunkEmbeddingPipeline.test.js` — passed with all 13 tests green.
- Ran `node --experimental-test-module-mocks tests/chunkEmbeddingPipeline.real.test.js` — both real-pipeline tests passed.
- Confirmed duplicate prevention, stable vector IDs, retry success, partial failure isolation, processing status validation, and no MongoDB data loss under failed indexing scenarios.

**Files Created:**
- `server/src/services/vectorMetadataService.js`
- `server/tests/vectorMetadataService.test.js`

**Files Modified:**
- `server/src/services/qdrantService.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/vectorMetadataService.test.js` — all 7 test cases passed (schema extraction, fallback handling, validation errors, source mapping, citation formatting, model hydration, user isolation enforcement).
- Ran `node tests/qdrantService.test.js` — Qdrant infrastructure tests passed.
- Ran `node tests/embeddingService.test.js` — 384-d vector generation verified.
- Ran `node tests/document_processing.test.js` — Phase 4B pipeline regression suite passed.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4C-3 — Chunk-to-Embedding Pipeline Integration

**Changes Made:**
- Extended `DocumentChunk` schema with `embeddingStatus` (`pending`|`indexed`|`failed`) and `embeddingError` fields to track per-chunk vector indexing state independently of document processing state.
- Added compound index `{ materialId, embeddingStatus }` to `DocumentChunk` for efficient retry queries.
- Created `server/src/services/chunkEmbeddingPipeline.js` as the dedicated embedding orchestrator:
  - `embedChunksForMaterial(materialId)`: fetches all `pending`/`failed` chunks, embeds each via `embeddingService`, upserts into Qdrant via `qdrantService.upsertVector`, updates `embeddingStatus` in MongoDB.
  - `embedSingleChunk`: isolated per-chunk try/catch — failure of one chunk never stops others and never deletes the chunk.
  - Idempotent: chunks already in `embeddingStatus: 'indexed'` are skipped without re-embedding.
  - Bounded concurrency (`CONCURRENCY_LIMIT = 3`) to prevent transformer model memory exhaustion.
  - Both outer and inner error paths log clearly and never propagate to the caller.
- Wired `embedChunksForMaterial` into `documentProcessingService.processDocument` as a non-blocking fire-and-forget call after the material is marked `completed`. Embedding failures do not revert `processingStatus`.
- Created `server/tests/chunkEmbeddingPipeline.test.js` with 11 fully isolated tests using constructor-injection mocking (no real MongoDB, no real Qdrant).

**Files Created:**
- `server/src/services/chunkEmbeddingPipeline.js`
- `server/tests/chunkEmbeddingPipeline.test.js`

**Files Modified:**
- `server/src/models/DocumentChunk.js` (added `embeddingStatus`, `embeddingError`, compound index)
- `server/src/services/documentProcessingService.js` (wired embedding pipeline call)
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/chunkEmbeddingPipeline.test.js` — all 11 tests passed:
  - T1: Happy path — vector generated, Qdrant upserted, chunk marked `indexed`
  - T2: Embedding failure — chunk NOT deleted, `embeddingStatus` = `failed`
  - T3: Qdrant failure — chunk NOT deleted, `embeddingStatus` = `failed`
  - T4: Multiple chunks produce separate, independent embeddings
  - T5: Already-indexed chunks skipped on retry (idempotent)
  - T6: Partial failure — other chunks still indexed, all chunks preserved in MongoDB
  - T7: Zero pending chunks — returns early, no embedding calls made
  - T8: 384-dimensional vector contract verified
  - T9a/b/c: Phase 4B regression — extraction, cleaning, and chunking still pass
- Ran `node tests/document_processing.test.js` — all 6 Phase 4B tests passed.
- Ran `node tests/qdrantService.test.js` — Qdrant infrastructure tests passed.
- Ran `node tests/vectorMetadataService.test.js` — all 7 metadata service tests passed.
- Syntax checked all modified/created files via `node --check`.

**Scope Boundaries:**
- No semantic search, search API, RAG, or LLM generation implemented.
- Qdrant collection setup and client configuration remains in Amit's `qdrantService.js`.
- Upload request is never blocked by embedding; embedding runs fully in the background.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Anukool Negi

**Task Worked On:**
Phase 4C Tasks 4C-5 (Semantic Search Service) & 4C-6 (Protected Semantic Search API)

**Changes Made:**
- Added `searchVectors` method to `server/src/services/qdrantService.js` to execute Qdrant similarity search with retries.
- Added `setGenerateEmbeddingForTests` helper to `server/src/services/embeddingService.js`.
- Created `server/src/services/semanticSearchService.js` implementing `searchSemanticChunks` which:
  - Generates query embedding using the existing `embeddingService`.
  - Constructs Qdrant filter object with mandatory `userId` filter and optional `subjectId`, `unitId`, `topicId`, `materialId` filters.
  - Enforces ownership validation across `Subject`, `Unit`, `Topic`, and `StudyMaterial` records.
  - Performs Qdrant similarity search.
  - Hydrates matching chunks and materials from MongoDB.
  - Formats clean citations and returns sanitized chunk results (omitting raw vectors and Qdrant internal IDs).
- Created `server/src/controllers/searchController.js` and `server/src/routes/searchRoutes.js` exposing `POST /api/search` protected by `authenticateToken`.
- Updated `server/src/app.js` to mount `app.use('/api/search', searchRoutes)`.
- Created `server/tests/semanticSearch.test.js` covering input validation, user isolation, hierarchical filtering, happy path hydration, and protected endpoint behavior.
- Marked Tasks 4C-5 and 4C-6 as completed in `TASKDONE.md`.

**Files Created:**
- `server/src/services/semanticSearchService.js`
- `server/src/controllers/searchController.js`
- `server/src/routes/searchRoutes.js`
- `server/tests/semanticSearch.test.js`

**Files Modified:**
- `server/src/services/qdrantService.js`
- `server/src/services/embeddingService.js`
- `server/src/app.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node server/tests/semanticSearch.test.js` — all 4 test suites passed.
- Ran `node server/tests/embeddingService.test.js` — passed.
- Ran `node server/tests/qdrantService.test.js` — passed.
- Ran `node server/tests/vectorMetadataService.test.js` — passed.
- Ran `node server/tests/chunkEmbeddingPipeline.test.js` — passed (13/13 passed).
- Ran `node server/tests/document_processing.test.js` — passed (6/6 passed).
- Ran `node --check` syntax check across all created and modified JavaScript files.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Anshul Gusain

**Task Worked On:**
Phase 4C Task 4C-8 — Processing State + Frontend Integration

**Changes Made:**
- Integrated frontend material list and processing UI with actual backend status values (`uploaded`, `processing`, `completed`, `failed`).
- Represented multi-stage asynchronous processing lifecycle: `File uploaded` -> `Text extraction` -> `Chunking & Cleaning` -> `Building knowledge index`.
- Maintained non-intrusive auto-polling (every 3 seconds) for materials in active processing states without blocking user interactions.
- Added UX reassurance note informing users that background processing and indexing can continue asynchronously while they navigate elsewhere.
- Integrated robust failure handling with contextual error messaging and retry capability calling the existing backend retry endpoint (`/api/materials/:id/retry`).
- Ensured no sensitive vector values, internal Qdrant IDs, or embedding arrays are exposed in the frontend.
- Verified zero fake progress percentages or invented backend statuses are displayed.

**Files Created:**
None (reused and integrated existing component architecture).

**Files Modified:**
- `client/src/components/MaterialList/MaterialList.jsx`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `npm run build` in `client` — successfully built production bundle in 579ms with 0 errors.
- Ran `node server/tests/vectorMetadataService.test.js` — all 7 tests passed.
- Ran `node server/tests/chunkEmbeddingPipeline.test.js` — all 13 tests passed.
- Ran `node server/tests/semanticSearch.test.js` — all 4 test suites passed.
- Ran `node server/tests/document_processing.test.js` — all 6 Phase 4B tests passed.
- Confirmed full compatibility with Phase 1–3 and Phase 4A/B/C features.

## Date: 15 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4C-3 — Bugfix: Qdrant Vector ID Format & Collection Auto-Creation

**Context:**
Two runtime errors were discovered during live end-to-end testing with a real Qdrant Cloud cluster immediately after Phase 4C-3 implementation. Both were diagnosed and fixed in the same session.

**Bug 1 — Invalid Qdrant Point ID (400 Bad Request)**

The `buildStableVectorId` function in `qdrantService.js` produced a raw 64-character SHA-256 hex string (e.g. `988a2b3c4569c162...`). Qdrant's REST API strictly requires point IDs to be either UUIDs or unsigned 64-bit integers. A raw hex string caused every upsert to return `400 Bad Request`.

Fix: Reformatted the first 32 hex characters of the SHA-256 digest into the standard `8-4-4-4-12` UUID layout (e.g. `7a619da3-7d0d-e15e-0cc4-1b397561621d`). The value remains deterministic and stable — the same chunk always maps to the same Qdrant point ID.

**Bug 2 — Collection Not Found (404 Not Found)**

The `embedChunksForMaterial` function attempted to upsert vectors directly without first ensuring the Qdrant collection existed. The collection is not created at server startup, so the first upsert into an empty cluster returned `404 Not Found` on every attempt.

Fix: Added `await createCollection()` at the start of `embedChunksForMaterial`, before the chunk loop. `createCollection()` is already idempotent — it checks whether the collection exists and only creates it if missing.

**Bug 3 — Incorrect `processingStatus` Revert on Embedding Failure**

Amit's Phase 4C-7 code set `processingStatus = 'failed'` on the `StudyMaterial` document when any chunk failed Qdrant indexing. This violated the design contract: document processing had already completed successfully and the material should remain `'completed'`. This caused the UI to show a "Failed" card even though the PDF was fully extracted and chunked.

Fix: Removed the block that reverted `processingStatus`. Embedding failures are now tracked exclusively via `DocumentChunk.embeddingStatus = 'failed'`, which is the correct source of truth for the indexing state.

**Files Modified:**
- `server/src/services/qdrantService.js` (fixed UUID format in `buildStableVectorId`)
- `server/src/services/chunkEmbeddingPipeline.js` (added `createCollection()` call; removed incorrect `processingStatus` revert; removed unused `StudyMaterial` import)
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node tests/chunkEmbeddingPipeline.test.js` — all 13 tests passed after fixes.
- Ran `node --check` syntax check on all modified files.
- Verified UUID format is valid: `7a619da3-7d0d-e15e-0cc4-1b397561621d` (length 36, passes UUID regex).
- Verified determinism: same chunk identity always produces the same UUID.
- Live tested with a real Qdrant Cloud cluster (sa-east-1, AWS): uploaded a 12-chunk PDF and confirmed `indexed=12, failed=0, skipped=0` in the server terminal.
- Confirmed the `reviseai_document_chunks` collection was auto-created in the Qdrant dashboard without any manual intervention.
    

## Date: 18 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4D Task 1 — AI Generation Contract & Architecture Analysis

**Changes Made:**
- Analyzed existing Phase 4 architecture and RAG vector metadata format.
- Created `server/src/contracts/aiGenerationContract.js` outlining Zod schemas for generation requests and response validation.
- Defined 9 content types (MCQ, Flashcard, True/False, One-word, Fill-in-the-blank, Match the following, Sequence, Spot the mistake, What happens next).
- Merged "Put in order" and "Arrange the following in order" into a single `Sequence` type based on feedback.
- Ensured the generation pipeline will validate and parse structured output from the LLM cleanly.

**Files Created:**
- `server/src/contracts/aiGenerationContract.js`
- `server/tests/aiGenerationContract.test.js`

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Created and successfully ran `node --test tests/aiGenerationContract.test.js` to ensure the Zod validation works correctly.

## Date: 18 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
 Question & Flashcard Model Design

**Changes Made:**
- Designed and implemented MongoDB schemas for Questions and Flashcards with full metadata and validation support.
- Added hierarchical references for user, subject, unit, topic, and material.
- Added `sourceChunks` linkage to preserve RAG provenance and AI generation traceability.
- Enforced schema-level validation for required fields and enum values.
- Kept the implementation limited to the model layer, without services, APIs, or business logic.

**Files Created:**
- `server/src/models/Question.js`
- `server/src/models/Flashcard.js`

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node --check server/src/models/Question.js` successfully.
- Ran `node --check server/src/models/Flashcard.js` successfully.
- Verified required fields, enum values, and index declarations in both model schemas.
- Confirmed no API, service, embedding, or Qdrant logic was introduced.

**Status:**
Completed


## Date: 18 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4D Task 2 — RAG Context Retrieval & Context Builder

**Changes Made:**
- Implemented `server/src/services/ragContextService.js`.
- Utilized the existing `semanticSearchService.searchSemanticChunks` to fetch vectors.
- Implemented `buildRagContext()` with chunk deduplication using `chunkId`.
- Enforced a max character limit (default 15,000) for prompts to prevent context overflows.
- Passed along all semantic search tracking variables back to the caller for accurate `sources` generation to enable LLM traceability.
- Wrote tests in `server/tests/ragContextService.test.js` covering error validation, empty results handling, text deduplication, and bounds enforcement.

**Files Created:**
- `server/src/services/ragContextService.js`
- `server/tests/ragContextService.test.js`

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran the unit test file `ragContextService.test.js` to verify empty results and limits logic.

## Date: 18 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4D Task 3 — AI Generation Service & LLM Integration

**Changes Made:**
- Created `server/src/services/aiGenerationService.js` to orchestrate AI content generation.
- Integrated `ragContextService` to retrieve context for the LLM.
- Implemented `callGeminiApi` with retry logic for robust Gemini API integration.
- Constructed a system instruction prompt restricting the LLM to only output facts present in the retrieved RAG context.
- Formatted retrieved chunks into a numbered list so the LLM can reference them in `sourceChunkIds`.
- Utilized Zod schema validation using the `AIGenerationResponseSchema` from Task 1.
- Implemented `validateAndHydrateResponse` to ensure strict schema adherence of the LLM JSON output.
- Wrote `server/tests/aiGenerationService.test.js` covering validation errors, insufficient RAG context, successful generation, and LLM output parsing failures.

**Files Created:**
- `server/src/services/aiGenerationService.js`
- `server/tests/aiGenerationService.test.js`

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node --test tests/aiGenerationService.test.js` successfully with all 4 tests passing.

## Date: 18 September 2026

### Time: Current session

### Team Member Name: Anshul Gusain

**Task Worked On:**
Phase 4D Prompt 1 — Revision Questions & Flashcard Experience (Stitch Project `8356759800152041564`)

**Changes Made:**
- Implemented 9 approved Stitch revision frontend screen designs and interactive component modules:
  1. `QuickPickCard.jsx` & CSS Module: 3-option card selection with hover/focus/active 3D press effects, category badges, and progress bar.
  2. `FillTheGapCard.jsx` & CSS Module: Interactive sentence with dynamic dashed gap, selectable chips, AI hint sparkle, inline feedback evaluation with check/error icons, and continue button.
  3. `FlashcardCard.jsx` & CSS Module (Front & Back): 3D perspective shutter/flip interaction (`perspective: 1200px` / `transform-style: preserve-3d`), question concept front, Coffman conditions back, and rating actions (`Again`, `Good`, `Easy`).
  4. `ShortAnswerCard.jsx` & CSS Module: Question prompt with real-time character counter (`0 / 300`), limit warnings, focus glow, and 3D Submit button.
  5. `ShortAnswerEvaluation.jsx` & CSS Module: User answer quote box, circular SVG score ring (`8 / 10`), floating animated `+20 XP` badge, criteria checklist, and cyan AI Quick Tip box.
  6. `CorrectFeedbackModal.jsx` & CSS Module: Celebratory floating `+10 XP` badge popup with animated sparkles, "GREAT JOB!" glowing badge, and answer recap.
  7. `WrongFeedbackModal.jsx` & CSS Module: Friendly failure state with shake animation (`animate-shake`), highlighted wrong choice with cross, and conceptual correction message.
  8. `ComboRewardModal.jsx` & CSS Module: Bouncy entrance animation (`combo-bounce`), `🔥 COMBO ×5` badge, grand `+25 XP BONUS` gradient, and Continue Journey action.
- Updated `Revision.jsx` and `Revision.module.css` to orchestrate an integrated revision session flow with streak counters, XP tracker, commitment modal, and a 9-tab Stitch screen switcher for live preview and testing.
- Fixed corrupted UTF-16 / null-byte encoding in `docs/Phase/Phase_4/TASKDONE.md` and updated task status.
- Validated client production bundle with `npm run build` (vite build passing with zero errors).

**Files Created:**
- `client/src/pages/Revision/components/QuickPickCard.jsx`
- `client/src/pages/Revision/components/QuickPickCard.module.css`
- `client/src/pages/Revision/components/FillTheGapCard.jsx`
- `client/src/pages/Revision/components/FillTheGapCard.module.css`
- `client/src/pages/Revision/components/FlashcardCard.jsx`
- `client/src/pages/Revision/components/FlashcardCard.module.css`
- `client/src/pages/Revision/components/ShortAnswerCard.jsx`
- `client/src/pages/Revision/components/ShortAnswerCard.module.css`
- `client/src/pages/Revision/components/ShortAnswerEvaluation.jsx`
- `client/src/pages/Revision/components/ShortAnswerEvaluation.module.css`
- `client/src/pages/Revision/components/CorrectFeedbackModal.jsx`
- `client/src/pages/Revision/components/CorrectFeedbackModal.module.css`
- `client/src/pages/Revision/components/WrongFeedbackModal.jsx`
- `client/src/pages/Revision/components/WrongFeedbackModal.module.css`
- `client/src/pages/Revision/components/ComboRewardModal.jsx`
- `client/src/pages/Revision/components/ComboRewardModal.module.css`

**Files Modified:**
- `client/src/pages/Revision/Revision.jsx`
- `client/src/pages/Revision/Revision.module.css`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Executed `npm run build` in `client/` - transformed 100 modules and built production bundle in ~900ms with zero errors.
- Verified interactive flow across all 9 revision states.
- Verified 3D shutter/flip animation on Flashcards.
- Verified responsive layout for mobile and desktop screens.
- Verified no server/backend code was modified.

## Date: 18 September 2026

### Time: Current session

### Team Member Name: Anshul Gusain

**Task Worked On:**
Phase 4D Prompt 2 — Advanced Revision Modes & Session Flow (Stitch Project `8356759800152041564`)

**Changes Made:**
- Implemented 8 approved advanced Stitch Revision screens and interactive frontend components:
  1. `MatchItCard.jsx` & CSS Module: Concept-to-definition matching with left/right column ports, dynamic connection states, instant match feedback, error shake on mismatch, timer counter, and "+15 XP" completion banner.
  2. `PutInOrderCard.jsx` & CSS Module (Immersion Mode): Sequential packet reordering (SYN, SYN-ACK, ACK) with numbered rank badges, up/down positional controls, drag indicators, order verification, and "PERFECT SEQUENCE! +15 XP" celebration banner.
  3. `SpotTheMistakeCard.jsx` & CSS Module: Interactive clickable sentence tokens, detection of erroneous keyword ("unreliable"), strikethrough animation with green correction ("reliable"), "NICE CATCH! +15 XP" reward banner, and AI explanation card.
  4. `TrueFalseCard.jsx` & CSS Module: Large False/True dual buttons with icon circles, top sparkle gradient accent line, animated pop-in result banner with conceptual rationale, and "+10 XP" reward.
  5. `ScenarioChoiceCard.jsx` & CSS Module: Real-world engineering dilemma card ("Reliable and ordered data delivery"), Choice A (TCP with Shield) vs Choice B (UDP with Speed), vibrant hover elevation, and architectural AI evaluation.
  6. `WhatHappensNextCard.jsx` & CSS Module: Scenario analysis card with CPU icon and sparkle pulse, 4 bento-style prediction choices (A, B, C, D), dynamic priority aging explanation, and "+15 XP" reward.
  7. `RankItCard.jsx` & CSS Module: Vertical FASTEST-to-SLOWEST track indicator, drag & arrow positional controls for memory hierarchy items (CPU Cache, RAM, SSD, HDD), and "PERFECT ORDER! +15 XP" overlay modal.
  8. `SessionCompleteCard.jsx` & CSS Module: Celebratory trophy header with floating sparkles, 4-card metric summary (Total XP, Accuracy %, Daily Streak 🔥, Time Spent), topic mastery breakdown with animated gradient progress bars, and "Return to Dashboard" / "Revise Again" navigation.
- Integrated all 17 revision modes seamlessly into `client/src/pages/Revision/Revision.jsx` with progressive mode flow, user XP/streak persistence, and a comprehensive 17-tab Stitch navigator for live inspection.
- Verified all components use Google Material Symbols and project CSS design tokens (`primary`: `#4441cc`, `primary-container`: `#5e5ce6`, `secondary`: `#9026c3`, `tertiary`: `#005e79`, etc.).
- Strictly respected the frontend-only boundary (zero backend modifications).
- Validated client production build with `npm run build` (vite build passing with zero errors).

**Files Created:**
- `client/src/pages/Revision/components/MatchItCard.jsx`
- `client/src/pages/Revision/components/MatchItCard.module.css`
- `client/src/pages/Revision/components/PutInOrderCard.jsx`
- `client/src/pages/Revision/components/PutInOrderCard.module.css`
- `client/src/pages/Revision/components/SpotTheMistakeCard.jsx`
- `client/src/pages/Revision/components/SpotTheMistakeCard.module.css`
- `client/src/pages/Revision/components/TrueFalseCard.jsx`
- `client/src/pages/Revision/components/TrueFalseCard.module.css`
- `client/src/pages/Revision/components/ScenarioChoiceCard.jsx`
- `client/src/pages/Revision/components/ScenarioChoiceCard.module.css`
- `client/src/pages/Revision/components/WhatHappensNextCard.jsx`
- `client/src/pages/Revision/components/WhatHappensNextCard.module.css`
- `client/src/pages/Revision/components/RankItCard.jsx`
- `client/src/pages/Revision/components/RankItCard.module.css`
- `client/src/pages/Revision/components/SessionCompleteCard.jsx`
- `client/src/pages/Revision/components/SessionCompleteCard.module.css`

**Files Modified:**
- `client/src/pages/Revision/Revision.jsx`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Executed `npm run build` in `client/` — Vite built client bundle in ~550ms with 0 errors.
- Tested interactive matching, reordering, mistake spot, true/false choices, scenario decisions, predictions, ranking, and session complete screens.
- Verified responsive layouts across mobile (375px–780px) and desktop (1280px–2560px).
- Verified that no backend code or database files were touched.


## Date: 18 September 2026

### Time: Current session

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4 — Task 5: Validation & Persistence Layer

**Changes Made:**
- Implemented strict validation for AI-generated Question and Flashcard payloads.
- Added sourceChunks enforcement and ObjectId-level checks for metadata.
- Added persistence logic with duplicate detection and ownership validation.
- Enforced hierarchy checks across Subject, Unit, Topic, and Material before save.
- Kept the implementation scoped to validation and persistence only.

**Files Created:**
- `server/src/services/contentValidationService.js`
- `server/src/services/contentPersistenceService.js`

**Files Modified:**
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Status:**
Completed

- Developer: Amit Rawat  
- Task: Phase 4 — Task 5: Testing Verification (Validation & Persistence)  
- Description: Added strict test coverage and verified duplicate handling, ownership validation, failure safety, and return contract consistency  
- Status: Completed  

## Date: 18 September 2026

### Time: Current session

### Team Member Name: Anukool Negi

**Task Worked On:**
Phase 4 — Protected API Integration

**Changes Made:**
- Created `server/src/controllers/aiController.js` to process content-generation requests, derive `userId` from `authenticateToken` middleware, validate input bounds/types, and verify resource ownership.
- Created `server/src/routes/aiRoutes.js` exposing `POST /api/ai/generate` protected by `authenticateToken`.
- Mounted `/api/ai` router in `server/src/app.js`.
- Enforced strict hierarchical ownership validation (`Subject`, `Unit`, `Topic`) via `validateHierarchyOwnership`.
- Ensured backend AI credentials (`GEMINI_API_KEY`) remain strictly backend-only and are never exposed in responses or logs.
- Standardized JSON success responses (`{ success: true, data: { generatedContent, meta } }`) and error handling.
- Created comprehensive test suite `server/tests/protected_ai_api.test.js` covering authentication protection, input/format validation, hierarchy/ownership checks, body spoofing prevention, and AI service integration.

**Files Created:**
- `server/src/controllers/aiController.js`
- `server/src/routes/aiRoutes.js`
- `server/tests/protected_ai_api.test.js`

**Files Modified:**
- `server/src/app.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `node --check` syntax verification across created and modified files.
- Executed `node --test server/tests/protected_ai_api.test.js` (13/13 tests passed).
- Executed full test suite runner across 7 test files (`aiGenerationContract.test.js`, `aiGenerationService.test.js`, `ragContextService.test.js`, `vectorMetadataService.test.js`, `content_validation_persistence.test.js`, `document_processing.test.js`, `protected_ai_api.test.js`) with 38 passing tests and 0 failures.

**Status:**
Completed


## Date: 20 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4E/4F Task B-1 — Review Generation Contract & Dependencies

**Changes Made:**
- Verified the completed 4D Generation Contract (aiGenerationContract.js) ensuring all schemas enforce sourceChunkIds.
- Reviewed the RAG retrieval and context builder (ragContextService.js) to confirm character bounds and structural mapping.
- Verified the AI provider integration (aiGenerationService.js) to confirm prompt structure isolates LLM generation to the retrieved context chunks only.
- Created verification report confirming the phase dependencies are fully robust for 4E/4F expansion.

**Files Created:**
- None

**Files Modified:**
- docs/Phase/Phase_4/TASKDONE.md
- docs/Phase/Phase_4/TIMELINE.md

**Branch Name:**
- Phase_4

**Testing Performed:**
- Reviewed test suite output for aiGenerationContract.test.js, ragContextService.test.js, and aiGenerationService.test.js.
- No new functional code required testing for this verification step.

**Status:**
Completed

## Date: 20 September 2026

### Time: 10:20  am

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4E: Finalize Question & Flashcard Database Schemas (Task A-1)

**Changes Made:**
- Updated `Question` and `Flashcard` schemas to include the required hierarchy metadata, difficulty, tags, source, AI metadata, and status fields.
- Enforced enum validation and object ID / required-field checks for production-safe schema integrity.
- Added efficient user/subject/topic/material indexes for query scalability.
- Reworked validation logic to reject invalid enum values and incomplete AI metadata while preserving existing duplicate and ownership checks.

**Files Created:**
- None.

**Files Modified:**
- `server/src/models/Question.js`
- `server/src/models/Flashcard.js`
- `server/src/services/contentValidationService.js`
- `server/tests/content_validation_persistence.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Testing Performed:**
- Ran `cd /Users/amitrawat/Documents/ReviseAi/Revise-Ai/server && node --test tests/content_validation_persistence.test.js`
- Verified 10/10 tests passed.
- Confirmed valid/invalid cases for required fields, enums, missing AI metadata, and preserved duplicate/ownership rules.

## Date: 20 September 2026

### Time: 11:54 IST

### Team Member Name: Anukool Negi

**Task Worked On:**
U-1 — GENERATION API

**Changes Made:**
- Verified and exposed protected backend API endpoint `POST /api/ai/generate` in `server/src/routes/aiRoutes.js` and `server/src/controllers/aiController.js`.
- Ensured authoritative `userId` extraction from `authenticateToken` middleware (`req.userId`), preventing body spoofing.
- Validated request input fields (`subjectId`, `unitId`, `topicId`, `totalItems`, `difficulty`, `requestedTypes`) with strict bounds and error messages.
- Enforced resource ownership validation via `validateHierarchyOwnership` ensuring strict user isolation across subjects, units, and topics.
- Connected controller to existing `aiGenerationService.js` and RAG context builder (`ragContextService.js`), maintaining backend-only `GEMINI_API_KEY` handling.
- Verified standardized response structure (`{ success: true, data: { generatedContent, meta } }`) and safe error responses without leaking internal stack traces or secrets.
- Re-executed full test suite across AI pipeline (`protected_ai_api.test.js`, `aiGenerationContract.test.js`, `aiGenerationService.test.js`, `ragContextService.test.js`, `vectorMetadataService.test.js`, `content_validation_persistence.test.js`) confirming 37/37 tests passing with 0 failures.

**Files Created:**
- None.

**Files Modified:**
- `server/src/routes/aiRoutes.js`
- `server/src/controllers/aiController.js`
- `server/src/app.js`
- `server/tests/protected_ai_api.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- Phase_4

**Testing Performed:**
- Ran `node --test server/tests/protected_ai_api.test.js` (13/13 tests passed).
- Executed full test runner across 6 core Phase 4 test files (`node --test server/tests/aiGenerationContract.test.js server/tests/aiGenerationService.test.js server/tests/ragContextService.test.js server/tests/vectorMetadataService.test.js server/tests/content_validation_persistence.test.js server/tests/protected_ai_api.test.js`) — 37 tests passed, 0 failures.

**Status:**
Completed

## Date: 20 September 2026

### Time: 12:13pm

### Team Member Name: Amit Rawat

**Task Worked On:**
Phase 4E: A2 — Add Validation, Indexing, and Data Integrity Rules to Question & Flashcard Schemas
  
**Changes Made:**
- Tightened the existing `Question` and `Flashcard` schemas without redesigning the A1 structure.
- Added strict required-field validation and minimum-length checks for core content text.
- Enforced enum validation for `difficulty`, `status`, `source`, and question type constraints.
- Added the required single and compound indexes for user, subject, topic, and created-at filtering.
- Kept data integrity logic focused on valid references and consistent schema typing without introducing new model relationships.

**Files Created:**
- None.

**Files Modified:**
- `server/src/models/Question.js`
- `server/src/models/Flashcard.js`
- `server/src/services/contentValidationService.js`
- `server/tests/content_validation_persistence.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Validation added:**
- required-field enforcement for `userId`, `subjectId`, and core content fields
- enum validation for `difficulty`, `status`, and `source`
- minimum-length checks for `questionText`, `front`, and `back`
- MCQ validation for non-empty `options` and matching `correctAnswer`
- `tags` array validation and AI metadata checks

**Indexes added:**
- single: `userId`, `subjectId`, `topicId`, `createdAt`
- compound: `userId + subjectId`, `userId + topicId`, `subjectId + topicId`
- optional: `difficulty`

**Testing Performed:**
- Ran `cd /Users/amitrawat/Documents/ReviseAi/Revise-Ai/server && node --test tests/content_validation_persistence.test.js`
- Verified 11/11 tests passed with 0 failures.

**Status:**
Completed

## Date: 20 September 2026

### Time: Current session

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
Phase 4E/4F Task B-2 — Multi-Type Prompt Templates

**Changes Made:**
- Added `ShortAnswer` support as the 10th content type in `aiGenerationContract.js`.
- Extracted dynamic template logic into `server/src/prompts/promptTemplates.js`.
- Integrated `promptTemplates.js` into `aiGenerationService.js` to build modular system instructions per request.
- Verified test suite integration for the new prompt format and updated schema.

**Files Created:**
- `server/src/prompts/promptTemplates.js`
- `server/tests/promptTemplates.test.js`

**Files Modified:**
- `server/src/contracts/aiGenerationContract.js`
- `server/src/services/aiGenerationService.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Created unit tests for dynamic prompt construction (`promptTemplates.test.js`).
- Re-ran the whole AI generation test suite (`aiGenerationService.test.js` and `aiGenerationContract.test.js`), resulting in all tests successfully passing.

**Status:**
Completed


## Date: 30 October 2026

### Time: 21:48 IST

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
FIX-01 — Align Question/Flashcard MongoDB Schemas and Content Validation (Audit References: A1, A2)

**Changes Made:**
- Aligned persisted content types with the AI generation contract: `MCQ`, `Flashcard`, `TrueFalse`, `OneWord`, `FillInTheBlank`, `MatchTheFollowing`, `Sequence`, `SpotTheMistake`, `WhatHappensNext`, and `ShortAnswer`.
- Preserved backward compatibility for legacy records with types `SHORT`, `LONG`, `TRUE_FALSE`, and `FILL_BLANK`.
- Added polymorphic fields to `Question.js`: `pairs` (min 3 for MatchTheFollowing), `orderedItems` (min 3 for Sequence), `statementWithMistake`, `mistake`, `correction`, `scenario`, `correctOutcome`, `incorrectOutcomes`, `idealAnswer`, `statement`, `front`, and `back`.
- Updated `Flashcard.js` with explicit `type: 'Flashcard'` attribute and index without breaking existing document structure.
- Reworked `contentValidationService.js` to normalize contract-style fields (`statement`, `question`, `answer`, `sourceChunkIds`) and model-style fields (`questionText`, `correctAnswer`, `sourceChunks`) across all 10 types.
- Enhanced `contentPersistenceService.js` (`saveQuestion` and `saveFlashcard`) to support all 10 content types with text normalization, deduplication, and source chunk mapping.
- Added comprehensive test coverage in `server/tests/content_validation_persistence.test.js` (TEST 12, TEST 13, TEST 14, TEST 15) validating all 10 types, invalid input rejection, legacy types, Mongoose schema validation, and persistence contracts.

**Files Modified:**
- `server/src/models/Question.js`
- `server/src/models/Flashcard.js`
- `server/src/services/contentValidationService.js`
- `server/src/services/contentPersistenceService.js`
- `server/tests/content_validation_persistence.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Ran `node --test server/tests/content_validation_persistence.test.js` — all 15 tests passed cleanly with 0 warnings.
- Ran full AI and validation regression suite (`aiGenerationContract.test.js`, `promptTemplates.test.js`, `aiGenerationService.test.js`, `ragContextService.test.js`, `vectorMetadataService.test.js`, `chunkEmbeddingPipeline.test.js`, `qdrantService.test.js`, `content_validation_persistence.test.js`) — 34/34 tests passed.

**Status:**
Completed

**Remaining Blockers:**
Persistence API endpoints (`POST /api/questions`, `POST /api/flashcards`) and retrieval APIs (`GET /api/questions`, `GET /api/flashcards`), as well as wiring to `POST /api/ai/generate` and the Frontend Revision UI remain to be addressed in subsequent tasks.


## Date: 30 October 2026

### Time: 21:58 IST

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
FIX-02 — Align Controller VALID_TYPES with Generation Contract (Audit Reference: U1)

**Changes Made:**
- Updated `VALID_TYPES` in `server/src/controllers/aiController.js` to include `'ShortAnswer'`, aligning the controller with all 10 types supported by `aiGenerationContract.js` and `promptTemplates.js`.
- Exported `VALID_TYPES` and `VALID_DIFFICULTIES` from `aiController.js` for modular validation reuse.
- Updated integration test suite `server/tests/protected_ai_api.test.js` to assert that `requestedTypes: ['ShortAnswer']` succeeds and passes validation to `aiGenerationService`.
- Asserted that invalid types continue to return HTTP 400 with a detailed error listing all 10 supported types.
- Preserved all existing authentication, parameter bounds, hierarchy checks, and RAG generation logic without unrelated changes.

**Files Modified:**
- `server/src/controllers/aiController.js`
- `server/tests/protected_ai_api.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Executed `node --test server/tests/protected_ai_api.test.js` — all 15 tests passed.
- Executed regression suite (`aiGenerationContract.test.js`, `promptTemplates.test.js`, `aiGenerationService.test.js`, `content_validation_persistence.test.js`) — 25/25 tests passed.

**Status:**
Completed

**Remaining Blockers:**
Direct automatic persistence of generated content to MongoDB during generation, and creation of `GET /api/questions` & `GET /api/flashcards` retrieval APIs.


## Date: 30 October 2026

### Time: 21:58 IST

### Team Member Name: Anukool Negi

**Task Worked On:**
FIX-02 — Align Controller VALID_TYPES with Generation Contract (Audit Reference: U1)

**Changes Made:**
- Updated `VALID_TYPES` in `server/src/controllers/aiController.js` to include `'ShortAnswer'`, aligning the controller with all 10 types supported by `aiGenerationContract.js` and `promptTemplates.js`.
- Exported `VALID_TYPES` and `VALID_DIFFICULTIES` from `aiController.js` for modular validation reuse.
- Updated integration test suite `server/tests/protected_ai_api.test.js` to assert that `requestedTypes: ['ShortAnswer']` succeeds and passes validation to `aiGenerationService`.
- Asserted that invalid types continue to return HTTP 400 with a detailed error listing all 10 supported types.
- Preserved all existing authentication, parameter bounds, hierarchy checks, and RAG generation logic without unrelated changes.

**Files Modified:**
- `server/src/controllers/aiController.js`
- `server/tests/protected_ai_api.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Executed `node --test server/tests/protected_ai_api.test.js` — all 15 tests passed.
- Executed regression suite (`aiGenerationContract.test.js`, `promptTemplates.test.js`, `aiGenerationService.test.js`, `content_validation_persistence.test.js`) — 25/25 tests passed.

**Status:**
Completed

**Remaining Blockers:**
Direct automatic persistence of generated content to MongoDB during generation, and creation of `GET /api/questions` & `GET /api/flashcards` retrieval APIs.


## Date: 30 October 2026

### Time: 22:09 IST

### Team Member Name: Bikram Singh Bisht

**Task Worked On:**
FIX-03 — Topic-Aware RAG Retrieval Improvement (Audit Reference: Topic-aware RAG retrieval)

**Changes Made:**
- Diagnosed the root cause: `aiGenerationService.js` line 179 passed `"Generate <difficulty> difficulty content of types: <types>"` as the semantic query to `ragContextService.buildRagContext()`, which mapped poorly to academic topic vectors in Qdrant.
- Implemented and exported `buildSemanticRagQuery(context, _params)` in `aiGenerationService.js`. Priority chain: (1) explicit `searchQuery` override, (2) pre-resolved names (`topicName`, `unitName`, `subjectName` on context), (3) DB lookup via `Topic.findById`, `Unit.findById`, `Subject.findById` (`.lean()`, non-fatal try/catch), (4) generic fallback.
- Replaced the hardcoded query in `generateContent` with `await buildSemanticRagQuery(context, parameters)`.
- Extended `GenerationRequestSchema` in `aiGenerationContract.js` with four optional `context` fields: `topicName`, `unitName`, `subjectName`, `searchQuery`.
- Updated `aiController.js` to extract and forward the four optional fields from `req.body` / `req.body.context` into the generation context passed to `aiGenerationService.generateContent()`.
- Added 6 new focused unit tests in `server/tests/aiGenerationService.test.js` covering all query-building scenarios.

**Files Modified:**
- `server/src/contracts/aiGenerationContract.js`
- `server/src/services/aiGenerationService.js`
- `server/src/controllers/aiController.js`
- `server/tests/aiGenerationService.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- Unit suite: `node --test server/tests/aiGenerationService.test.js` — **10/10 pass** (4 existing + 6 new FIX-03 tests).
- Full regression: `node --test server/tests/aiGenerationContract.test.js server/tests/promptTemplates.test.js server/tests/aiGenerationService.test.js server/tests/content_validation_persistence.test.js server/tests/vectorMetadataService.test.js server/tests/chunkEmbeddingPipeline.test.js server/tests/qdrantService.test.js` — **34/34 pass** (0 failed).

**Status:**
Completed

**Remaining Blockers:**
- Retrieval accuracy improvement is analytically justified but cannot be measured without live Qdrant data with uploaded PDFs indexed per topic.
- Direct automatic persistence of generated content to MongoDB during generation, and creation of `GET /api/questions` & `GET /api/flashcards` retrieval APIs remain outstanding.


## Date: 30 October 2026

### Time: 22:20 IST

### Team Member Name: Amit Rawat

**Task Worked On:**
FIX-04 — Wire AI Generation Output to MongoDB Persistence (Audit References: A4, U1)

**Changes Made:**
- Created `server/src/services/generationPersistenceService.js`:
  - `resolveMaterialId()` — resolves the correct StudyMaterial from caller-supplied `materialId` (with ownership/hierarchy validation) or auto-resolves the most recent completed material for the user's subject/unit/topic hierarchy.
  - `mapItemToPayload()` — maps AI contract output items (all 10 types) to the persistence payload format expected by `contentPersistenceService.saveQuestion`/`saveFlashcard`. Handles field renaming (`question→questionText`, `answer→correctAnswer`, boolean→string for TrueFalse, etc.), sets `source: 'AI'`, `aiMetadata`, `tags`, and `status: 'active'`.
  - `persistGeneratedItems()` — batch persistence orchestrator with partial-success semantics. Routes Flashcard items to `saveFlashcard`, all others to `saveQuestion`. Aggregates outcomes (`saved`, `duplicates`, `failed`, `errors`, `savedIds`).
- Updated `server/src/controllers/aiController.js`:
  - Imported `resolveMaterialId` and `persistGeneratedItems` from the new service.
  - Added `materialId` extraction from `req.body`/`req.body.context`.
  - After successful AI generation, calls `resolveMaterialId()` then `persistGeneratedItems()`.
  - Persistence errors are caught and reported in the response but do NOT cause the API to fail — generated content is always returned.
  - Response enriched with `data.persistence` summary.
  - Gracefully handles missing completed materials with `persistence.skipped: true`.
- Created `server/tests/generationPersistence.test.js` with 20 tests across 3 suites using dependency injection.

**Files Created:**
- `server/src/services/generationPersistenceService.js`
- `server/tests/generationPersistence.test.js`

**Files Modified:**
- `server/src/controllers/aiController.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- FIX-04 suite: `node --test server/tests/generationPersistence.test.js` — **20/20 pass** (0 failed).
- Full regression (8 test files): `node --test server/tests/aiGenerationContract.test.js server/tests/promptTemplates.test.js server/tests/aiGenerationService.test.js server/tests/content_validation_persistence.test.js server/tests/vectorMetadataService.test.js server/tests/chunkEmbeddingPipeline.test.js server/tests/qdrantService.test.js server/tests/generationPersistence.test.js` — **54/54 pass** (0 failed).
- Database verification: **BLOCKED** — no live MongoDB instance available. Manual verification steps documented in test file.

**Status:**
Completed

**Remaining Blockers:**
- Live MongoDB end-to-end persistence verification requires a running server with uploaded+processed PDF material.
- `GET /api/questions` and `GET /api/flashcards` retrieval APIs not yet implemented (separate task).


## Date: 31 October 2026

### Time: 07:12 IST

### Team Member Name: Amit Rawat

**Task Worked On:**
FIX-05 — Connect & Scope Duplicate Prevention in Live Generation Pipeline (Audit Reference: A5)

**Changes Made:**
- Implemented `buildDuplicateFilter(data, textKey, normalizedText)` in `server/src/services/contentPersistenceService.js`:
  - Enforces user data isolation by anchoring query on authenticated `userId`.
  - Scopes to `subjectId` if present.
  - Scopes to academic hierarchy: when `topicId` is provided, matches either the same `topicId` or `materialId` within the subject. When `unitId` is provided without `topicId`, matches `unitId` or `materialId`. When neither is provided, scopes to `materialId`.
  - Normalizes text with case-insensitivity and escapes regex special characters safely.
- Enhanced `saveQuestion` and `saveFlashcard` in `contentPersistenceService.js`:
  - Queries `findOne(duplicateFilter)` prior to creation.
  - When a duplicate is detected, skips insertion, preserves existing document records, status (`active`/`archived`), tags, and metadata untouched, returning `duplicate: true`.
  - Handles concurrent creation race conditions (Mongo error E11000) by re-querying the duplicate filter and returning the existing record gracefully instead of throwing a 500 error.
- Enhanced `persistGeneratedItems` in `server/src/services/generationPersistenceService.js`:
  - Provides detailed reporting: `saved`, `duplicates`, `skipped`, `savedIds`, `duplicateIds`, `skippedIds`, `savedItems`, `skippedItems`.
  - Records existing MongoDB IDs of skipped duplicates and provides text & reason in `skippedItems`.
  - Sequential processing within batch prevents in-batch duplicate insertion if the LLM produces duplicate questions in a single response.
- Standardized fallback response structure in `server/src/controllers/aiController.js` to ensure uniform shape across success, empty, and fallback branches.
- Created `server/tests/duplicateDetection.test.js` with 13 focused tests covering hierarchy scoping, text normalization, regex escaping, duplicate vs non-duplicate saves, user isolation, E11000 concurrent race recovery, and batch reporting.

**Files Created:**
- `server/tests/duplicateDetection.test.js`

**Files Modified:**
- `server/src/services/contentPersistenceService.js`
- `server/src/services/generationPersistenceService.js`
- `server/src/controllers/aiController.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- FIX-05 suite: `node --test server/tests/duplicateDetection.test.js` — **13/13 pass** (0 failed).
- Persistence regression: `node --test server/tests/generationPersistence.test.js server/tests/content_validation_persistence.test.js` — **35/35 pass** (0 failed).
- Full Phase 4 regression (10 test suites across 9 files): `node --test server/tests/aiGenerationContract.test.js server/tests/promptTemplates.test.js server/tests/aiGenerationService.test.js server/tests/content_validation_persistence.test.js server/tests/vectorMetadataService.test.js server/tests/chunkEmbeddingPipeline.test.js server/tests/qdrantService.test.js server/tests/generationPersistence.test.js server/tests/duplicateDetection.test.js` — **67/67 pass** (0 failed, 0 cancelled, 0 skipped).

**Status:**
Completed

**Remaining Blockers:**
- Duplicate detection is exact text match (case-insensitive and trimmed). Semantic near-duplicates (different phrasing with identical meaning) are not detected as duplicates unless text matches.
- Live MongoDB end-to-end verification remains blocked by the local sandboxed test environment without live database access.
- `GET /api/questions` and `GET /api/flashcards` retrieval APIs remain to be implemented in subsequent tasks.


## Date: 31 October 2026

### Time: 07:23 IST

### Team Member Name: Anukool Negi

**Task Worked On:**
FIX-06 — Protected Question & Flashcard Retrieval APIs (Audit References: U3, U4)

**Changes Made:**
- Implemented `server/src/services/contentRetrievalService.js`:
  - `getQuestions(userId, queryOptions)`: retrieves paginated questions for the authenticated user; supports filters (`subjectId`, `unitId`, `topicId`, `materialId`, `type`, `difficulty`, `status`, `search`); validates ID formats and enums; enforces hierarchy ownership; returns `{ questions, pagination }`.
  - `getQuestionById(userId, questionId)`: retrieves a single question scoped strictly to the authenticated user; returns 400 for malformed IDs, 403 for cross-user unauthorized access, and 404 for non-existent questions.
  - `getFlashcards(userId, queryOptions)`: retrieves paginated flashcards for the authenticated user; supports filters and text search on front/back.
  - `getFlashcardById(userId, flashcardId)`: retrieves a single flashcard scoped strictly to the authenticated user; distinguishes 403 from 404.
- Implemented controllers:
  - `server/src/controllers/questionController.js`: `getQuestionsController` and `getQuestionByIdController`.
  - `server/src/controllers/flashcardController.js`: `getFlashcardsController` and `getFlashcardByIdController`.
- Implemented routes:
  - `server/src/routes/questionRoutes.js`: mounted at `/api/questions` (protected by `authenticateToken`). Includes `GET /`, `GET /subject/:subjectId`, and `GET /:questionId`.
  - `server/src/routes/flashcardRoutes.js`: mounted at `/api/flashcards` (protected by `authenticateToken`). Includes `GET /`, `GET /subject/:subjectId`, and `GET /:flashcardId`.
- Mounted new routes in `server/src/app.js`.
- Created comprehensive test suite `server/tests/contentRetrieval.test.js` with 19 tests across 4 suites covering happy path, pagination, empty results, 400 validation, 403 cross-user protection, 404 not found, and controller responses.

**Files Created:**
- `server/src/services/contentRetrievalService.js`
- `server/src/controllers/questionController.js`
- `server/src/controllers/flashcardController.js`
- `server/src/routes/questionRoutes.js`
- `server/src/routes/flashcardRoutes.js`
- `server/tests/contentRetrieval.test.js`

**Files Modified:**
- `server/src/app.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- FIX-06 suite: `node --test server/tests/contentRetrieval.test.js` — **19/19 pass** (0 failed).
- Full Phase 4 regression (14 test suites across 10 files): `node --test server/tests/aiGenerationContract.test.js server/tests/promptTemplates.test.js server/tests/aiGenerationService.test.js server/tests/content_validation_persistence.test.js server/tests/vectorMetadataService.test.js server/tests/chunkEmbeddingPipeline.test.js server/tests/qdrantService.test.js server/tests/generationPersistence.test.js server/tests/duplicateDetection.test.js server/tests/contentRetrieval.test.js` — **86/86 pass** (0 failed, 0 cancelled, 0 skipped).

**Status:**
Completed

**Remaining Blockers:**
- Frontend revision components currently consume mock fixtures (`mockRevisionData.js`) and need to be wired to these newly exposed endpoints (`GET /api/questions`, `GET /api/flashcards`) in the frontend integration step.




## Date: 01 November 2026

### Time: 21:04 IST

### Team Member Name: Anukool Negi

**Task Worked On:**
FIX-07 — Advanced Filtering, Safe Pagination & Batch Retrieval (Audit References: U5, U6, U7)

**Changes Made:**
- Enhanced `server/src/services/contentRetrievalService.js`:
  - Implemented `validatePaginationAndSort(page, limit, sort)` validating `page >= 1`, `1 <= limit <= 100`, and sorting options (`newest`, `oldest`, `difficulty`) with deterministic `_id` tiebreakers.
  - Implemented `validateHierarchyParams(userId, subjectId, unitId, topicId, materialId)` enforcing hierarchy dependencies (`topicId` requires `unitId`, `unitId` requires `subjectId`) and user ownership validation via `validateHierarchyOwnership`.
  - Implemented `parseBatchIds(ids)` with strict 24-char hex format checks and max 100 limit.
  - Added support for `status` filtering (`active`, `archived`, `failed`, or `all` to retrieve both active and archived content).
  - Enforced immutable user ownership security by locking `filter.userId` to authenticated `userId`, neutralizing any attempted override via query parameters.
- Implemented batch retrieval controllers and routes:
  - `server/src/controllers/questionController.js`: added `batchGetQuestionsController`.
  - `server/src/controllers/flashcardController.js`: added `batchGetFlashcardsController`.
  - `server/src/routes/questionRoutes.js`: registered `POST /batch`.
  - `server/src/routes/flashcardRoutes.js`: registered `POST /batch`.
- Expanded `server/tests/contentRetrieval.test.js` to 36 tests covering:
  - Combined filters across hierarchy, type, difficulty, status.
  - Hierarchy dependency enforcement.
  - Active/archived content filtering.
  - User ownership override prevention.
  - Safe pagination boundaries (first, last, beyond).
  - Invalid query parameter validation (400 Bad Request).
  - Batch retrieval (comma-separated, array, size bounds, controllers).

**Files Modified:**
- `server/src/services/contentRetrievalService.js`
- `server/src/controllers/questionController.js`
- `server/src/controllers/flashcardController.js`
- `server/src/routes/questionRoutes.js`
- `server/src/routes/flashcardRoutes.js`
- `server/tests/contentRetrieval.test.js`
- `docs/Phase/Phase_4/TASKDONE.md`
- `docs/Phase/Phase_4/TIMELINE.md`

**Branch Name:**
- `Phase_4`

**Testing Performed:**
- FIX-07 suite: `node --test server/tests/contentRetrieval.test.js` — **36/36 pass** (0 failed).
- Full Phase 4 regression (16 test suites across 10 files): `node --test server/tests/aiGenerationContract.test.js server/tests/promptTemplates.test.js server/tests/aiGenerationService.test.js server/tests/content_validation_persistence.test.js server/tests/vectorMetadataService.test.js server/tests/chunkEmbeddingPipeline.test.js server/tests/qdrantService.test.js server/tests/generationPersistence.test.js server/tests/duplicateDetection.test.js server/tests/contentRetrieval.test.js` — **103/103 pass** (0 failed, 0 cancelled, 0 skipped).

**Status:**
Completed

**Remaining Blockers:**
- Revision UI wiring to consume the newly implemented filtering, pagination, and batch endpoints will be handled in subsequent tasks (Revision UI was intentionally untouched per task constraints).

## 2026-11-07 — Phase 4F Practice Engine

**Implemented:**
- Added the authenticated `PracticeSession` model with filters, question order, answer records, score, status, and completion timestamps.
- Added protected practice-session APIs for start, fetch, answer submission, and completion.
- Added user-scoped question filtering by subject, unit, topic, difficulty, and type.
- Added randomized question selection with a maximum session size of 50.
- Added deterministic objective grading for scalar answers, matching, and sequence questions.
- Connected the Revision page to start real MCQ practice sessions and submit answers while preserving the existing UI fallback.

**Validation:**
- Phase 4F and related regression tests: **89/89 pass**.
- Client production build: **passed**.
- Client lint: **passed with existing warnings**.

**Status:**
Phase 4F practice engine completed. Phase 4G subjective RAG evaluation, Phase 4H performance tracking, and later Phase 4 work remain pending.
