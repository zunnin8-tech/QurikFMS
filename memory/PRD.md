# StitchFlow — Garment Factory ERP (PRD)

## Original Problem Statement
Build a Garment Factory ERP for a textile manufacturer (Kurti/Coat, Polo, Hosiery). 20 modules spanning roles/RBAC, master data, fabric inventory, production lots, cutting, embroidery, worker distribution, stitching (piece-rate earnings), outsourcing, clipping, pressing/packing, dispatch, worker management, payroll & ledgers, accessories, vendors, expenses, profit/costing, real-time lot tracking, and a dashboard.

## User Choices
- Auth: Emergent-managed Google login (RBAC on top)
- Priority v1 modules: Production Lot tracking + Cutting/Stitching, Payroll & Worker Ledger, Fabric & Accessories Inventory, Dashboard + Real-time Lot tracking
- Stack: FastAPI + MongoDB + React
- Currency PKR (Rs.), English
- Design: Modern colorful SaaS + clean industrial dashboard

## Architecture
- Backend: FastAPI (`/app/backend/server.py`), all routes prefixed `/api`. Auth via Emergent OAuth session-data exchange; session_token in httpOnly cookie + Bearer fallback. UUID `id` fields, `{_id:0}` projections.
- DB: MongoDB collections — users, user_sessions, departments, vendor_categories, articles, vendors, workers, fabric_purchases, cutting, embroidery, lots, stitching, stage_entries, dispatch, piece_rates, ledger, accessories, accessory_txns, expenses.
- Frontend: React + React Query + Tailwind + sonner. Sidebar layout, role-based nav. Fonts: Outfit/Plus Jakarta Sans.

## User Personas
Admin (Owner), Factory Manager, Store Keeper, Accountant, Production Supervisor, Worker.

## Core Requirements (static)
RBAC, lot-centric production tracking, auto fabric consumption on cutting, auto piece-rate earnings → worker ledger on stitching, live inventory (fabric/accessories), payroll balances, dashboard KPIs.

## Implemented (2026-06-09) — v1 MVP
- Emergent Google auth + RBAC (first user = Admin; Users & Roles page).
- Master Data: Departments (seeded), Vendor Categories (seeded), Articles, Vendors.
- Fabric Inventory: purchases + live stock (purchased − consumed).
- Accessories: items + purchase/issue transactions with remaining stock.
- Production Lots: auto LOT-YYYY-NNN, list + detail with stage timeline.
- Cutting (auto fabric consumption), Embroidery (send/receive/reject), Stitching (auto earnings → ledger credit), Clipping/Packing stages, Dispatch.
- Workers (search by name/phone/CNIC), Payroll summary, per-worker Ledger (credit/debit/balance).
- Piece Rates by operation/article/size-range. Expenses.
- Dashboard KPIs + recent lots live tracking.
- Verified: 21/21 backend tests pass; key frontend flows pass.

## Backlog / Remaining (P1/P2)
- P1: Profit & Costing module (fabric+embroidery+stitching+packing+accessories+overhead → cost/piece); Outsourcing/Vendor ledger view; Worker Distribution module (per-size assignment).
- P1: Edit/Delete for production entries + idempotent ledger compensation when stitching edited/deleted.
- P2: Atomic lot-number counter; batch compute_tracking ($in/aggregation); pagination; pin CORS origin; unique indexes on worker phone/CNIC; article images upload (object storage).

## Next Tasks
1. Profit & Costing dashboard per lot.
2. PUT/DELETE for stitching/cutting with ledger reconciliation.
3. Vendor ledger & outsourcing tracking.
