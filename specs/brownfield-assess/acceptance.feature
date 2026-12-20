# Define. Owner: product-owner agent. Gate: with prd.md, one approval. Check: sdlc gherkin brownfield-assess.

Feature: Assess a brownfield repo into a technical backlog
  As a tech lead taking over an existing repo
  I want its issues found, scored and planned
  So that the first sprints start on evidence, with nothing changed yet

  @R1 @AC-1 @subsystem
  Scenario: The assessment leaves the repo's own files unchanged
    Given a git repo with "src/app.js" committed
    When the assessment runs with its output in "docs/assessment"
    Then "git status" shows changes only under "docs/assessment"

  @R1 @AC-2 @unit
  Scenario: No scanner is run with a fix or write flag
    Given the list of scanners the assessment knows
    When their arguments are read
    Then none contains "fix", "--write", "--update" or "--verify"

  @R2 @AC-3 @unit
  Scenario: A scanner missing for a detected stack is a gap
    Given a repo with "package.json" and "package-lock.json"
    And only "gitleaks" is installed
    When the scan plan is made
    Then "osv-scanner" and "opengrep" are listed as gaps with how to install them

  @R3 @AC-4 @unit
  Scenario Outline: Exploited vulnerabilities and leaked secrets rank first
    Given a finding "<finding>" with security severity <severity>
    And CISA KEV lists "<kev>"
    When the backlog is ranked
    Then its band is "<band>"

    Examples:
      | finding                     | severity | kev            | band |
      | CVE-2021-44228 in log4j     | 10.0     | CVE-2021-44228 | P0   |
      | generic-api-key in .env     | 0        |                | P0   |
      | CVE-2024-0001 in lodash     | 7.5      |                | P2   |
      | eval-use in src/app.js      | 3.0      |                | P3   |

  @R4 @AC-5 @unit
  Scenario: Staleness lists end-of-life runtimes and hotspots
    Given ".nvmrc" pins Node "16"
    And "src/billing.js" changed in 12 commits and "src/util.js" in 1
    When staleness is reported
    Then Node 16 is listed as past end of life
    And "src/billing.js" is the first hotspot

  @R5 @AC-6 @unit
  Scenario: Golden tests are planned for untested hotspots
    Given hotspot "src/billing.js" has no test and hotspot "src/util.js" has "test/util.test.js"
    When the golden test plan is written
    Then it has an item for "src/billing.js" with a technique, boundary inputs and a coverage target
    And it has no item for "src/util.js"

  @R6 @AC-7 @unit
  Scenario: One upgrade groups its vulnerabilities into one item, with no secret value
    Given 3 vulnerabilities in package "lodash" and a secret finding whose snippet is "placeholder-value-42"
    When the backlog is written
    Then one item reads "Upgrade lodash" with 3 findings, its score arithmetic, an effort and acceptance criteria
    And the backlog text does not contain "placeholder-value-42"

  @R7 @AC-8 @unit
  Scenario: A hotspot refactor waits for its golden tests
    Given hotspot "src/billing.js" has a complexity finding and no test
    When the backlog is ordered
    Then the golden test item for "src/billing.js" comes before its refactor item
    And the refactor item names the golden test item as a prerequisite
