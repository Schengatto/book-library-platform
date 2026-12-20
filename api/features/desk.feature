Feature: Desk pickup and return

  Background:
    Given the business time is 2027-03-10T09:00:00Z
    And the member "anna" has a balance of "10.00" euros
    And "anna" placed a hold on "9780747532743"

  Scenario: The librarian hands over a held book and the loan gets a due date
    When the librarian confirms the pickup of the hold of "anna"
    Then the desk action is accepted
    And the loan of "anna" is due on 2027-03-31
    And the reference has 1 committed copies

  Scenario: A hold that has expired cannot be collected
    When 49 hours pass
    And the librarian confirms the pickup of the hold of "anna"
    Then the desk action is refused with "HOLD_EXPIRED"

  Scenario: The librarian takes a book back and the copy is free again
    Given the librarian confirmed the pickup of the hold of "anna"
    When the librarian records the return of the loan of "anna"
    Then the desk action is accepted
    And the reference has 0 committed copies
    And "anna" has 0 commitments
