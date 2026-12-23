# 0002: PermitDo files the permit

Date: 2026-12-23. Status: on a branch, not live.

**Decision.** PermitDo stops selling a document the contractor files and becomes a service: the contractor sends a job, the software prepares it, a person checks it and files it with the town.

**Why.** A contractor who fills in a form and then files it is still doing the permit. The value is not having to. This is the owner's judgment; no contractor has confirmed it yet.

**What follows**

- The contractor has one list of jobs and answers questions. There is no permit form.
- The fence and shed engine (`web/src/lib/nc`) is unchanged. It now runs behind a job (`web/src/lib/service-prep.ts`), asks in the job's messages, and hands anything it can't do to a person.
- Every other kind of permit starts with a person.
- Nothing can be marked filed without the license holder's signed permission. A database trigger enforces it.
- Admin reads and writes only through database functions that check the admin list and a second factor from the last 12 hours, and log what was opened or changed. There are no admin table policies, so an admin's ordinary pages can't show other companies' data.
- The $39 downloads and Contractor Pro stay for permits already made, but nothing links to buying them.

**Not done yet.** Texting, photos, collecting the town's fee, and more than one admin working a job at once.
