Feature: Business clock

  Scenario: The business clock moves by hand
    Given the business time is 2027-03-10T09:00:00Z
    When 49 hours pass
    Then the business time should be 2027-03-12T10:00:00Z
