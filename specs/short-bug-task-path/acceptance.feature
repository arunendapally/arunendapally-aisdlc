Feature: A short path for bugs and tasks

  @R1 @AC-1 @subsystem
  Scenario: Bugs and tasks start short and complete
    Given a repo set up for ai-sdlc
    When a bug and a task are started
    Then each document holds every section its checks read, in under 250 words, and is empty until someone fills it

  @R2 @AC-2 @subsystem
  Scenario: The whole path is said at the start
    Given a repo set up for ai-sdlc
    When a bug and a task are started
    Then each answer names its own steps in order, up to the raised PR

  @R3 @AC-3 @subsystem
  Scenario: The tests are still proved
    Given a repo set up for ai-sdlc
    When a bug and a task are started
    Then the bug's steps have a failing test before the fix and a proof after it, and the task's steps have any new test fail without the change
