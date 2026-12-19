Feature: Catalogue search

  Background:
    Given an empty catalogue
    And the catalogue holds "Harry Potter" by "J.K. Rowling" published in 2000
    And the catalogue holds "The Lord of the Rings" by "J.R.R. Tolkien" published in 1954
    And the catalogue holds "Old Manuscript" by "Anonymous" with an unknown year

  Scenario Outline: A typed word finds a title whatever its case and accents
    When I search the catalogue for the title "<typed>"
    Then the search finds "Harry Potter"

    Examples:
      | typed  |
      | potter |
      | PÓTT   |

  Scenario: Stop-words do not stop a title from being found
    When I search the catalogue for the title "the lord of the"
    Then the search finds "The Lord of the Rings"

  Scenario: A year bound leaves out a reference with an unknown year
    When I search the catalogue published from 1900
    Then the search finds "Harry Potter"
    And the search finds "The Lord of the Rings"
    And the search does not find "Old Manuscript"
