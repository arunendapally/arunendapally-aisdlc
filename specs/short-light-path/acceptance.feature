Feature: A short path for small features

  @R1 @AC-1 @subsystem
  Scenario: A small feature starts with the short documents
    Given a repo set up for ai-sdlc
    When a small feature and a full-lane feature are started
    Then the small one's PRD holds Intent, Requirements and Out of scope only, and the full one's holds every section

  @R2 @AC-2 @subsystem
  Scenario: The whole path is said at the start
    Given a repo set up for ai-sdlc
    When a small feature is started
    Then the answer names each step in order, from the spec to the raised PR

  @R3 @AC-3 @subsystem
  Scenario: Build needs the approach, not a task list
    Given a small feature at Build with only its approach written
    When Build is requested
    Then it passes, and it is refused when a task list names a task that does not exist

  @R4 @AC-4 @subsystem
  Scenario: One warning names everything left out
    Given a small feature whose PRD has only the three required sections
    When Define is requested
    Then it passes with one warning that names every section left out

  @R5 @AC-5 @subsystem
  Scenario: The proof and the review still decide Verify
    Given a small feature at Verify written from the short documents
    When Verify is requested with no pre-review, or with an open finding
    Then it is refused
