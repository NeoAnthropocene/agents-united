---
name: workflow-rag-pipeline-deploy
description: End-to-end deployment workflow for Retrieval-Augmented Generation
  systems, vector indexing, hybrid search, and grounding checks. Use when
  executing rag pipeline deployment workflow workflows, phase transitions, and
  verification gates.
metadata:
  author: Agents Universe
  version: 1.0.0
  source: https://github.com/NeoAnthropocene/agents-universe
  license: MIT
  icon: 🔄
---

# Workflow: RAG Pipeline Deployment

## Overview & Scope
This workflow coordinates document ingestion, semantic chunking, vector embedding generation, vector collection indexing (Qdrant/Pinecone), and retrieval query endpoint verification.

## Execution Flowchart
```mermaid
graph TD
    Start([Start Deployment]) --> P1[Phase 1: Ingestion & Chunking Design]
    P1 --> InputCheck{"Source Documents & Embedding Model Ready?"}
    InputCheck -->|No| Abort1[Abort & Request Document Sources]
    InputCheck -->|Yes| P2[Phase 2: Vector Indexing & Hybrid Search Setup]
    P2 --> Gate1{"Verification Gate: Vector Index Ingest Complete?"}
    Gate1 -->|Fail| P2Retry[Stage failed batches for retry]
    P2Retry --> P2
    Gate1 -->|Pass| P3[Phase 3: Retrieval Verification & Grounding]
    P3 --> Gate2{"Recall Gate: Top-K Accuracy >= 95%?"}
    Gate2 -->|Fail| TuneParams[Adjust Chunk Overlap & HNSW Parameters]
    TuneParams --> P2
    Gate2 -->|Pass| Done([RAG Pipeline Live & Operational])
```

## Nothing goes out without a yes

Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.

## Phase 1: Ingestion & Chunking Design
- Clean and normalize raw documents (Markdown, PDF, HTML).
- Partition documents into semantic chunks with 15% overlap and metadata tagging.

## Phase 2: Vector Indexing & Hybrid Search Setup
- Generate embeddings using target model (OpenAI / BGE / Voyage).
- Stage the vectors and HNSW payload indexes. Bulk upsert vectors or retry a failed batch in the named shared collection only after the user's yes to this step.
- Configure the sparse BM25 index and cross-encoder locally. Apply each change to the named shared index only after the user's yes to this step.
- Without a yes, give the user the staged documents, available vectors, index settings and exact steps to finish ingestion and verification. Skip checks that need the shared changes.

## Phase 3: Retrieval Verification & Grounding
- Execute validation queries against diverse search intents.
- Verify that retrieved chunks contain source attribution and valid line citations.

## Phase Transition Criteria & Deterministic Verification Gates
| Transition | Prerequisites | Verification Command / Gate | Success Criteria |
|---|---|---|---|
| Phase 1 -> Phase 2 | Chunks prepared | Read a sample of the chunks | Each chunk is a complete passage with the planned overlap and its metadata tags |
| Phase 2 -> Phase 3 | Ingestion complete | `npm run test --if-present` | Vector collection stats confirm 100% vectors indexed |
| Phase 3 -> Completion | Retrieval tested | Read the answers to the validation queries beside their chunks | Every retrieved chunk names its source, and there are zero un-cited assertions |

## Validation Checkpoints & Recovery
- **Validation Checkpoint 1**: Verify embedding dimensionality matches vector collection config before batch upsert.
- **Validation Checkpoint 2**: Test hybrid search recall against golden QA pairs.
- **Recovery**: If the index is corrupt, restore the named snapshot or redirect queries to the named fallback collection only after the user's yes to this step for each action. Otherwise give the user the recovery steps.
