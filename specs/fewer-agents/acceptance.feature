Feature: Four agents instead of thirteen
  As a developer using the plugin
  I want a few agents, each with a reason to exist
  So that I do not route work between thirteen roles

  @R1 @AC-1 @unit
  Scenario: The plugin ships four agents
    Given the plugin's agents folder
    When its agents are listed
    Then they are architect, pre-reviewer, product-owner and safe-ai-sdlc-expert

  @R2 @AC-2 @unit
  Scenario: No command hands work to a removed agent
    Given the plugin's commands, templates and skill
    When they are searched for builder, tech-lead, qa-engineer, sre, dba, design-reviewer, ux-designer, performance-engineer and agentic-ai-expert as agents
    Then none is named

  @R3 @AC-3 @unit
  Scenario: The review packet names lenses, not removed agents
    Given a change to a migration
    When the review packet is built
    Then it lists "data (pre-reviewer lens)"

  @R4 @AC-4 @unit
  Scenario: The architect owns data, screens and ADR review
    Given the architect agent's instructions
    When they are read
    Then they cover the migration plan in expand-contract order, screen accessibility checks, and questions from another discipline on each ADR
