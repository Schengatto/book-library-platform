Feature: Loan purchase

  Background:
    Given the business time is 2027-03-06T09:00:00Z
    And the reference "9780747532743" has 4 copies and a retail price of "1.10" euros
    And the member "anna" has a balance of "10.00" euros
    And "anna" holds the reference
    And the librarian confirmed the pickup of the hold of "anna"

  Scenario: The loan is purchased once when the fees reach the retail price
    Given the business time is 2027-04-02T12:00:00Z
    When the purchase job runs
    Then "anna" has 6 late fee rows
    And the last late fee row of "anna" is "-0.10" euros
    And the loan of "anna" has status PURCHASED
    And the reference has 3 copies
    And the reference has 0 committed copies
    And "anna" has 0 commitments
    And the balance of "anna" is "5.90" euros

  Scenario: A second run posts nothing and the copies stay the same
    Given the business time is 2027-04-02T12:00:00Z
    And the purchase job runs
    When the purchase job runs
    Then "anna" has 6 late fee rows
    And the reference has 3 copies
    And "anna" has 0 commitments

  Scenario: A purchased loan cannot be returned
    Given the business time is 2027-04-02T12:00:00Z
    And the purchase job runs
    When the librarian records the return of the loan of "anna"
    Then the desk action is refused with "LOAN_PURCHASED"
    And the reference has 3 copies

  Scenario: A return on the purchase day before the job answers LOAN_PURCHASED
    Given the business time is 2027-04-02T12:00:00Z
    When the librarian records the return of the loan of "anna"
    Then the desk action is refused with "LOAN_PURCHASED"
    And the loan of "anna" has status PURCHASED
    And the reference has 3 copies
    And "anna" has 6 late fee rows
