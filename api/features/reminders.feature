Feature: Loan reminders

  Background:
    Given the business time is 2027-03-06T09:00:00Z
    And the member "anna" has a balance of "10.00" euros

  Rule: An active loan is reminded once, by Brussels day

    Background:
      Given the reference "9780747532743" has 1 copies and a retail price of "5.00" euros
      And "anna" holds the reference
      And the librarian confirmed the pickup of the hold of "anna"

    Scenario Outline: A due soon email is queued from two days before the due date
      Given the business time is <instant>
      When the due soon reminder job runs
      Then "anna" has <count> "due-soon" emails queued

      Examples:
        | instant              | count |
        | 2027-03-24T22:30:00Z | 0     |
        | 2027-03-24T23:30:00Z | 1     |
        | 2027-03-27T12:00:00Z | 1     |
        | 2027-03-28T12:00:00Z | 0     |

    Scenario Outline: An overdue email is queued from seven days after the due date
      Given the business time is <instant>
      When the overdue reminder job runs
      Then "anna" has <count> "overdue" emails queued

      Examples:
        | instant              | count |
        | 2027-04-02T21:30:00Z | 0     |
        | 2027-04-02T22:30:00Z | 1     |
        | 2027-04-03T12:00:00Z | 1     |
        | 2027-04-20T12:00:00Z | 1     |

    Scenario: Each reminder is queued once per loan
      Given the business time is 2027-03-25T12:00:00Z
      And the due soon reminder job runs
      And the business time is 2027-04-05T12:00:00Z
      And the overdue reminder job runs
      When the due soon reminder job runs
      And the overdue reminder job runs
      Then "anna" has 1 "due-soon" emails queued
      And "anna" has 1 "overdue" emails queued

    Scenario: A returned loan gets no due soon email
      Given the business time is 2027-03-25T12:00:00Z
      And the librarian records the return of the loan of "anna"
      When the due soon reminder job runs
      Then "anna" has 0 "due-soon" emails queued

    Scenario: A returned loan gets no overdue email
      Given the business time is 2027-03-27T12:00:00Z
      And the librarian records the return of the loan of "anna"
      And the business time is 2027-04-05T12:00:00Z
      When the overdue reminder job runs
      Then "anna" has 0 "overdue" emails queued

  Rule: A purchased loan is not reminded

    Background:
      Given the reference "9780747532743" has 1 copies and a retail price of "1.10" euros
      And "anna" holds the reference
      And the librarian confirmed the pickup of the hold of "anna"

    Scenario: A purchased loan gets no overdue email
      Given the business time is 2027-04-02T12:00:00Z
      And the purchase job runs
      And the loan of "anna" has status PURCHASED
      And the business time is 2027-04-05T12:00:00Z
      When the overdue reminder job runs
      Then "anna" has 0 "overdue" emails queued
