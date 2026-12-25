Feature: Code problems stop the build in repos that use the plugin
  As an agent building in a repo that uses the plugin
  I want known mistakes to stop the build with their reason
  So that they are fixed before anyone reviews them

  @R1 @R2 @AC-1 @unit
  Scenario: A new .NET repo gets its rules and a strict gate
    Given a repo that holds "Shop.sln" and no code
    When it is set up with the plugin
    Then its gate builds with every finding as a failure before it runs the tests, and each rule in its rules file has a reason

  @R1 @AC-2 @unit
  Scenario: A .NET repo with clean code gets the strict gate
    Given a .NET repo whose strict build passes
    When it is set up with the plugin
    Then its gate is the strict one

  @R3 @AC-3 @unit
  Scenario: A repo that does not pass a check keeps a gate it can pass
    Given a .NET repo whose strict build stops on "error CA1305"
    When it is set up with the plugin
    Then its gate runs the tests only, and the setup shows the "error CA1305" line

  @R4 @AC-4 @unit
  Scenario: A repo's own rules file is kept
    Given a .NET repo that has its own rules file
    When it is set up with the plugin
    Then the file is unchanged

  @R5 @AC-5 @unit
  Scenario: A repo's own checks run before its tests
    Given a repo whose scripts are lint, typecheck and test
    When it is set up with the plugin
    Then the gate is "npm run lint && npm run typecheck && npm test"

  @R6 @AC-6 @unit
  Scenario: A rule that keeps stopping the build is reported
    Given rule "CA1305" stopped the gate in 2 runs
    When the feedback loop collects the run's friction
    Then it reports "CA1305 stopped the build in 2 gate runs."
