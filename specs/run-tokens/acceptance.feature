Feature: See the tokens a piece of work used
  As a developer on a Claude subscription
  I want to see what one piece of work used
  So that I can judge whether the process was worth it

  @R1 @R2 @AC-1 @unit
  Scenario: The work's own session and its helper agents are added up once
    Given a session that did the work in 2 answers, one of them written to its record twice, and a helper agent that gave 1 answer
    When the developer asks for the work's metrics
    Then the tokens are those of the 3 answers, split into new input, cache reads and output

  @R3 @AC-2 @unit
  Scenario: Other work is not counted
    Given a request that opened the work and a request that completed it, one request before them, one after them, and a session on another branch
    When the developer asks for the work's metrics
    Then only the answers to the two requests that did the work are in the tokens

  @R4 @AC-3 @unit
  Scenario: Sessions kept somewhere else give no number
    Given no session of the work on this machine
    When the developer asks for the work's metrics
    Then the metrics say the sessions are not on this machine

  @R5 @AC-4 @unit
  Scenario: Raising the pull request shows the tokens
    Given a finished piece of work whose session is on this machine
    When its pull request is raised
    Then the tokens of the work are shown
