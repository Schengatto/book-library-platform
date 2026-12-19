Feature: Hold lifecycle

  Scenario: An expired hold cannot be cancelled
    Given the business time is 2027-03-10T09:00:00Z
    And the member "anna" has a balance of "10.00" euros
    And "anna" placed a hold on "9780747532743"
    When 49 hours pass
    And "anna" cancels the hold
    Then the cancel is refused with "HOLD_EXPIRED"
    And the balance of "anna" is "7.00" euros
