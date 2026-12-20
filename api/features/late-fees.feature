Feature: Late fees

  Background:
    Given the business time is 2027-03-06T09:00:00Z
    And the reference "9780747532743" has 1 copies and a retail price of "20.00" euros

  Scenario: Three late days across the daylight saving change are posted at 00:30 on 30 March
    Given the member "anna" has a balance of "10.00" euros
    And "anna" holds the reference
    And the librarian confirmed the pickup of the hold of "anna"
    And the loan of "anna" is due on 2027-03-27
    And the business time is 2027-03-29T22:30:00Z
    When the late fee job runs
    Then "anna" has 3 late fee rows of "-0.20" euros
    And the balance of "anna" is "6.40" euros

  Scenario: A day missed by the job is caught up at the next run
    Given the member "anna" has a balance of "10.00" euros
    And "anna" holds the reference
    And the librarian confirmed the pickup of the hold of "anna"
    And the business time is 2027-03-28T12:00:00Z
    And the late fee job runs
    And the business time is 2027-03-30T12:00:00Z
    When the late fee job runs
    Then "anna" has 3 late fee rows of "-0.20" euros
    And the balance of "anna" is "6.40" euros

  Scenario: A return two days late posts the two fees and frees the copy
    Given the member "anna" has a balance of "10.00" euros
    And "anna" holds the reference
    And the librarian confirmed the pickup of the hold of "anna"
    And the business time is 2027-03-29T12:00:00Z
    When the librarian records the return of the loan of "anna"
    Then the desk action is accepted
    And "anna" has 2 late fee rows of "-0.20" euros
    And the balance of "anna" is "6.60" euros
    And the reference has 0 committed copies
    And "anna" has 0 commitments

  Scenario: A member with 3.00 euros and one late day cannot place a hold
    Given the member "bob" has a balance of "6.00" euros
    And "bob" holds the reference
    And the librarian confirmed the pickup of the hold of "bob"
    And the business time is 2027-03-28T12:00:00Z
    And the reference "9780141036144" has 2 copies and a retail price of "20.00" euros
    When "bob" places a hold on the reference
    Then the hold is refused with "BALANCE_TOO_LOW"

  Scenario: A negative balance does not block the return
    Given the member "anna" has a balance of "3.00" euros
    And "anna" holds the reference
    And the librarian confirmed the pickup of the hold of "anna"
    And the business time is 2027-03-29T12:00:00Z
    When the librarian records the return of the loan of "anna"
    Then the desk action is accepted
    And the balance of "anna" is "-0.40" euros
    And the reference has 0 committed copies

  Scenario: A price edit after the pickup does not change the late fees
    Given the member "anna" has a balance of "10.00" euros
    And "anna" holds the reference
    And the librarian confirmed the pickup of the hold of "anna"
    And the retail price of the reference becomes "0.20" euros
    And the business time is 2027-03-29T12:00:00Z
    When the late fee job runs
    Then "anna" has 2 late fee rows of "-0.20" euros
    And the loan of "anna" has status ON_LOAN
