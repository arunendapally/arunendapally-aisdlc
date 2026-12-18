Feature: A lighter PRD in the light lane
  As a developer on a Scrum team
  I want a light story to need only its intent, requirements and scope
  So that I start building without a 137-line PRD

  @R1 @AC-1 @subsystem
  Scenario: A three-section light PRD passes Define
    Given a light-lane feature whose PRD has only Intent, Requirements and Out of scope
    And its acceptance.feature has a scenario per requirement
    When Define is requested
    Then Define passes on its checks

  @R2 @AC-2 @subsystem
  Scenario: The sections left out are named as warnings
    Given a light-lane feature whose PRD has no Problem and no Outcome metric
    When Define is requested
    Then the output warns that prd.md has no "## Problem" section
    And the output warns that prd.md has no "## Outcome metric" section

  @R2 @AC-3 @subsystem
  Scenario: An open Definition of done item only warns in the light lane
    Given a light-lane PRD with the item "Open questions answered or owned" left open
    When Define is requested
    Then the output warns about "Open questions answered or owned"
    And Define passes on its checks

  @R3 @AC-4 @subsystem
  Scenario: Out of scope is still required
    Given a light-lane PRD with Intent and Requirements but no Out of scope
    When Define is requested
    Then Define is refused because prd.md has no "## Out of scope" section

  @R4 @AC-5 @subsystem
  Scenario: The full lane keeps every section
    Given a full-lane PRD with only Intent, Requirements and Out of scope
    When Define is requested
    Then Define is refused because prd.md has no "## Problem" section

  @R5 @AC-6 @subsystem
  Scenario: Personal data still needs the full lane
    Given a light-lane PRD whose security need is the shopper's personal data
    When Define is requested
    Then the work moves to the full lane, so Design follows Define
