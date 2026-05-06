# FMCG Sales Team Mobile App — PRD

## Overview
A mobile-first field sales app for FMCG (Fast Moving Consumer Goods) sales teams. Role-based workspace covering beat plans, retailer visits, order management, product catalog, attendance tracking and analytics.

## Roles
- **Sales Rep** — Own orders/visits/attendance; view today's beat plan; place new orders.
- **Manager** — All team orders; approve/reject/deliver; team analytics.
- **Admin** — Full access; manage users, products, outlets.

## Core Features
1. JWT email/password auth (Bearer token in AsyncStorage)
2. Role-based dashboard with KPI bento grid and GPS attendance (Check In / Check Out)
3. Daily beat plan (outlets scheduled for today)
4. Product catalog with search + category filter + stock indicator
5. Outlets/retailers list with GPS-verified visit check-in
6. Order creation flow (outlet → products → qty → submit)
7. Order list with role-filtered view + manager approval workflow
8. Analytics: revenue, target achievement %, top products bar chart, team performance (manager/admin)

## Tech Stack
- **Backend**: FastAPI + MongoDB (motor), JWT (PyJWT), bcrypt, UUID-based IDs
- **Frontend**: React Native (Expo SDK 54) + Expo Router + AsyncStorage + axios + expo-location + lucide-react-native

## API Surface
`/api/auth/{login,register,me}`, `/api/products`, `/api/outlets`, `/api/orders` (+status PATCH), `/api/visits`, `/api/attendance`, `/api/beat-plan/today`, `/api/analytics/{summary,team}`, `/api/users`

## Seed Data
- 3 users (admin/manager/rep) — see `/app/memory/test_credentials.md`
- 8 products across Snacks / Beverages / Biscuits / Chocolate
- 6 Bangalore outlets across general_trade / modern_trade / horeca
- Beat plan preseeded for rep@fmcg.com (4 outlets today)
