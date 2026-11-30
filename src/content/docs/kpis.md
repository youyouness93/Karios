---
title: KPI definitions
summary: How Karios calculates MTTA, MTTR, MTBF and availability.
group: Reports
order: 9
---
All KPIs are calculated from breakdown timestamps. Cancelled false alarms and planned preventive maintenance are excluded.

## MTTA — Mean time to acknowledge

Time from the **breakdown declaration** to the **technician's acknowledgment**. This is the waiting time Karios is designed to cut. Karios shows both the mean and the **median**, which is less affected by a few unusual cases.

## MTTR — Mean time to repair

Time from the **acknowledgment** to the **machine running again**. It includes travel to the machine and the repair itself.

## Downtime

Time from the **declaration** to the **machine running again**: MTTA + MTTR for each breakdown.

## MTBF — Mean time between failures

Operating time divided by the number of breakdowns over the period, per machine. A higher MTBF means a more reliable machine.

## Availability

`(Planned production time − downtime) ÷ planned production time`, per machine, line or plant.

## Technician response rate

Share of the breakdowns sent to a technician that they acknowledged before escalation.

## Daily report

Every morning, the daily report summarizes yesterday's breakdowns, downtime, the KPIs above and the machines with the most downtime. Open it in *Reports* or print it as a PDF.
