# Spec Delta

## Purpose

Extends draft and live versions to routine graphs.

## ADDED Requirements

### Requirement: A graph routine has a draft and a live graph

A graph routine SHALL keep a live graph and a draft graph, with the same Update, Discard and Turn on
rules as a routine of steps. A run SHALL use the graph that was live, or for a test the draft, when
it started, and SHALL keep it when the routine changes later.

#### Scenario: Update while a run is going

- **GIVEN** a run of version 3 is waiting on an Ask me node
- **WHEN** the owner updates the routine to version 4
- **THEN** the waiting run continues on version 3's graph

#### Scenario: First save of a tree routine as a graph

- **WHEN** the owner saves a tree routine from the canvas
- **THEN** it becomes a graph routine with that graph as its draft, and its live tree keeps running until Update
