Feature: One run of an app, as a user would use it

  @R1 @AC-1 @subsystem
  Scenario: The app is started, used and stopped
    Given an app and the steps a user takes in it
    When it is run
    Then each step is listed as done, and the app no longer answers

  @R2 @AC-2 @subsystem
  Scenario Outline: What a person would see go wrong is reported
    Given an app where a user meets <problem>
    When it is run
    Then <problem> is reported, and nothing is left running

    Examples:
      | problem                                |
      | a console error                        |
      | an uncaught error                      |
      | a request answered with 500            |
      | a step that finds nothing              |
      | an app that stops at start             |
      | steps that end the run themselves      |

  @R3 @AC-3 @subsystem
  Scenario: Only a fresh app on this machine is used
    Given a deployed address, or one something already answers on
    When a run is asked for
    Then it is refused before anything starts
