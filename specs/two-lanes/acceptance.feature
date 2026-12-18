Feature: Two lanes, with bug, task and hotfix as kinds of the light lane
  As a developer
  I want two lanes and a few kinds
  So that I learn less before opening work

  @R1 @AC-1 @subsystem
  Scenario: A bug starts in the light lane, of the bug kind
    Given a repo using the plugin
    When a developer opens bug "mug" and task "bump"
    Then each is in the light lane with its kind, at Build, with bug.md or task.md
    And status shows "mug: Build (light lane (bug))"

  @R2 @AC-2 @unit
  Scenario: Work from before 0.13.0 reads the same
    Given work whose lane is stored as "bug"
    When its stages and document are read
    Then it is a bug in the light lane with bug.md

  @R3 @AC-3 @subsystem
  Scenario: A kind of the light lane is not added later
    Given a light-lane feature "demo"
    When an agent adds the kind "bug" to it
    Then it is refused and "demo" has no bug kind

  @R4 @AC-4 @subsystem
  Scenario: A bug's PR carries the lane and the kind
    Given a bug "mug" ready for its PR
    When the PR is opened
    Then it is labelled "lane:light" and "kind:bug"

  @R5 @AC-5 @subsystem
  Scenario: A bug keeps its line limit
    Given a bug whose change is 252 lines
    When Build is requested
    Then it is refused as over the light lane (bug) limit of 200
