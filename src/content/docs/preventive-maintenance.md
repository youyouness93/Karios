---
title: Preventive maintenance
summary: Recurring maintenance plans that schedule themselves.
group: Maintenance
order: 8
---
A **preventive maintenance plan** (PM) is a recurring job on a machine: lubrication every 7 days, inspection every 30 days, overhaul every 180 days.

## Create a plan

*Preventive → New plan*:

1. Choose the **machine** and give the plan a **title**.
2. Set the **frequency** in days and the **next due date**.
3. Add the **tasks**: each task becomes a checklist line.
4. Choose the default **assignee**.

## How it runs

When a plan is due, Karios creates a preventive work order. When the work order is completed, the next one is scheduled automatically from the completion date.

## Planned stops are not downtime

While a machine is in preventive maintenance, its status is **PM**. This time is planned work: it is never counted as a breakdown and never reduces availability or MTBF.

## Starting PM from a station

A station can start and finish PM on its machines with the station PIN, so operators and technicians on the floor don't need to sign in.
