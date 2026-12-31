Feature: Run the app like a user

  @R1 @AC-1 @subsystem
  Scenario: The app is started, used and stopped
    Given an app and the steps a user takes in it
    When the run is made
    Then it is green, names each step, and the app no longer answers

  @R2 @AC-2 @subsystem
  Scenario Outline: What the tests cannot see makes the run red
    Given an app whose page has <problem>
    When the run is made
    Then it is red and names <problem>

    Examples:
      | problem                       |
      | a console error               |
      | an uncaught error             |
      | a request answered with 500   |
      | a step that finds nothing     |
      | an app that stops at start    |

  @R3 @AC-3 @subsystem
  Scenario: Each run is kept
    Given a red run and a fix
    When the run is made again
    Then the log holds both runs, what went wrong in the first and what was changed before the second

  @R4 @AC-4 @subsystem
  Scenario: Five red runs end the loop
    Given 5 red runs in a row
    When a sixth is asked for
    Then the app is not started, and the 5 tries are listed for the report, until a person replies

  @R5 @AC-5 @subsystem
  Scenario: Build waits for a green run on this code
    Given a feature in a repo whose app starts
    When Build is requested with no run, with a red run, or with a green run on older code
    Then it is refused, and it passes with a green run on this code or a written reason

  @R6 @AC-6 @subsystem
  Scenario: Only a fresh app on this machine is run
    Given steps that point at a deployed address, or an address something already answers on
    When the run is made
    Then it is refused before anything starts, and no try is counted
