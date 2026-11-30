---
title: Dispatch rules
summary: How Karios picks the technician who receives a breakdown.
group: Configuration
order: 5
---
When a breakdown is declared, Karios selects **one technician** to notify first. The goal is the fastest response, not just the next name on a list.

## Who can be selected

Only technicians who are **on shift**, **not on break** and **not already busy** on another repair.

## How the choice is made

Among those technicians, Karios considers, in order:

1. **Preferred technicians** for that machine, if you set any (*Equipment → machine → Preferred technicians*).
2. **Skills**: an electrical symptom goes first to technicians with the electrical skill, a hydraulic symptom to hydraulic skills, and so on.
3. **Fair rotation**: the technician who has received the fewest breakdowns recently comes first, so the workload is shared.

## When nobody is available

If every technician is busy or on break, the breakdown is shown to all technicians and supervisors at once, and the escalation countdown still runs.

## Declining

A technician who declines is skipped for that breakdown and the next best technician is notified immediately.
