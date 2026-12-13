# Justice ULM

**Your Voice. Your Rights. Your Justice.**

Justice ULM is a social platform built with React, TypeScript, Vite and Supabase.

## Main platform features

- User profiles, posts, comments, feeds and social connections
- Groups, messaging, marketplace and community features
- Law Library and platform guidelines
- Admin Control Panel with server-verified administrator permissions
- Creator monetization eligibility based on 1,000 followers and 100 watch hours in the last 30 days
- Creator wallet, revenue-share ledger, payment-method records and withdrawal requests
- Admin review for creator monetization applications, revenue batches and withdrawals

## Creator monetization notes

- Creator balances are funded only when an administrator records actual advertising revenue.
- The current default revenue allocation is 70% to eligible creators and 30% to the Justice ULM platform.
- Revenue allocation is weighted by eligible creator watch time in the selected accounting period.
- The current withdrawal minimum is BDT 500.
- Payment methods supported in the wallet data model: bank transfer, bKash, Nagad and Rocket.
- Payouts are manually sent by an administrator and confirmed with a transaction reference. Automated payment-provider APIs are not connected yet.
- An advertising network such as Google Ad Manager or another approved provider must be connected before the platform can receive advertising revenue.
- Watch-time anti-fraud controls require further hardening before real-money distribution.

## Backend

Supabase provides authentication and PostgreSQL. Private creator-finance tables and service-only RPCs are used for wallet and payout data. Never expose service-role keys, database passwords or other server secrets in client code or Git.

## Deployment

The production project is hosted on Vercel and connected to this GitHub repository. Production deployment must be verified in Vercel after each release; a successful GitHub commit alone does not mean the production website has updated.
