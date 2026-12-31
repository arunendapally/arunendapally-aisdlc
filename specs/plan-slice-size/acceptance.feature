Feature: Slices sized for one agent, each with its own done-check
  As a developer who hands slices to agents
  I want a badly cut slice sent back before anyone starts it
  So that each slice is finished in one go without me

  @R1 @AC-1 @unit
  Scenario: A slice with no done-check is sent back
    Given a roadmap slice that does not name a command proving it is done
    When an agent starts the slice
    Then it is refused, nothing is created, and the refusal asks for the done-check

  @R1 @AC-7 @unit
  Scenario: A done-check shared with another slice is sent back
    Given two roadmap slices whose done-check is the same command
    When an agent starts one of them
    Then it is refused and the other slice is named

  @R2 @AC-2 @unit
  Scenario: An oversized slice is sent back
    Given a roadmap slice whose files need more than half of an agent's context
    When an agent starts the slice
    Then it is refused with the estimate, the limit and the biggest files

  @R3 @AC-3 @unit
  Scenario: A slice whose size or independence cannot be judged is sent back
    Given a roadmap slice that names no files and does not say how it goes live
    When an agent starts the slice
    Then it is refused and both gaps are named

  @R4 @AC-4 @unit
  Scenario: A slice left out of the roadmap is sent back
    Given a roadmap that does not list a slice
    When an agent starts that slice under the capability
    Then it is refused and asked to add the slice to the roadmap

  @R5 @AC-5 @unit
  Scenario: A well-cut slice starts, and started work goes on
    Given a slice with a done-check, a fitting size and a way to go live, and an older slice already started without them
    When an agent starts the first and asks for the gate of the second
    Then the first is created and the second is not refused for its cut

  @R6 @AC-6 @unit
  Scenario: Status shows badly cut slices before anyone starts them
    Given a roadmap with a badly cut slice placed now, another placed later and another already shipped
    When someone asks for the status
    Then only the slice placed now is named with its problems
