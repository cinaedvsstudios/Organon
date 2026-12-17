# Organon Local — Vision, methodology and roadmap

CINAEDVS Studios · 17 December 2026

**Connecting AI to your local workspace.**

## Vision

Organon Local is intended to bridge AI assistants and the files, applications and workflows on a user's own computer. Instead of repeatedly uploading documents, copying results between applications or manually executing every step, users can delegate bounded operations to an assistant while retaining control over their workspace.

The goal is an independently installed Windows utility, with a graphical controller and a modular Model Context Protocol (MCP) integration layer. The proposed public distribution is free; licensing and distribution arrangements remain subject to review.

## Architecture and method

- A local controller manages connection readiness, permissions, runtime lifecycle and diagnostics.
- MCP exposes structured operations rather than unrestricted shell access.
- Filesystem operations are scoped to approved locations, with separate read and write authority.
- Application integrations provide specialised operations, including Blender and browser workflows.
- Larger processing tasks should use bounded local jobs and return compact results, rather than transferring unnecessary raw data into model context.
- Changes should be previewable, validated against the original source, journalled and recoverable where supported.
- The user retains control of permission changes, external connections and execution authority.

A private per-user secure connection is preferred over a shared hosted file relay. Local hosting does not mean offline AI processing: data requested by an assistant may be transmitted to its provider.

## Development methodology

Development proceeds from verified local state and durable checkpoints. Establish requirements, implement focused changes, validate syntax and relevant behaviour, retain receipts, and distinguish implemented features from planned or unverified capabilities. Prefer reusable structured tools, deterministic processing and bounded outputs over repeated manual intervention.

The personal development installation is distinct from a generic distributable product. Public packages must be built from reviewed, allowlisted inputs, not copied from a personal installation.

## Current development direction

The working development ecosystem includes local file access, guarded editing, fixed validation commands, specialised application integrations and ongoing work on bulk processing, record matching, indexing, joins, pipelines and task queues. This is a direction of development, not a guarantee that every capability is available in every installation.

A related project, Organon AI, explores a standalone assistant using multiple AI providers and Organon Local as its local tool layer. Its self-development workflow aims to support source inspection, proposed edits, validation, authorised application and compilation with durable receipts. Standalone write and execution authorisation remains an outstanding integration requirement.

## Public release roadmap

1. **Readiness and licensing:** establish supported platforms and clients, dependency inventory, licences and redistribution rights.
2. **Portable configuration:** support user-selected folders and explicit access permissions without personal machine assumptions.
3. **Installation:** investigate a signed Windows installer, managed runtime, graphical first-run wizard and dependency repair.
4. **Client and application onboarding:** provide guided setup for supported MCP clients and optional application integrations. Verify provider eligibility rather than promising universal support.
5. **Operations:** provide start/stop controls, diagnostics, activity records, updates, rollback and clean uninstall.
6. **Release pipeline:** review generic build inputs, dependency notices, checksums, signing and exclusion of private configuration, credentials and data.
7. **Pilot and release:** verify installation, permissions, connection, updates and removal on clean Windows systems and obtain explicit release approval.

## Security and privacy principles

Read-only by default; least privilege; protected credential and system locations; no model-controlled permission escalation; no arbitrary host-shell access; no shared private credentials. Review filesystem traversal, links, race conditions and dependency integrity. Logs should avoid secrets and file contents by default. Users should be able to disconnect and revoke access.

## Status and limitations

Public distribution remains a future phase, subordinate to current development priorities. Installer technology, code licence, support model and release timing are not final. This document describes the intended product and engineering approach, not an available public installer or an official affiliation with any AI provider.

Project website: https://cinaedvsstudios.github.io/Organon/
