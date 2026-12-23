# Leagues in puzzligas

## Goal
The goal of the leagues system is to provide a way for players to compete in a structured environment through the puzzling competitions they assist to.

## Success metric

## Glossary

League: A league is a collection of standings that are calculated based on the results of the entries in each of the categories and competitions that are part of the league.
Types of leagues: Territorial leagues (only admin can create them) and open leagues (anyone can create them).
Season: A season is the period of time in which a league is active. A season start day is january 1st and ends on december 31st.
Owner/Manager: Nobody is owner of a territorial league. Creator and managers of open leagues is a role that permitts some operations on open leagues.
Link: A link is a connection between a league and a competition.

## Common rules

Leagues creation follow a requests system that have 3 possible states: pending, accepted and rejected.
Based on the leagues creation policies that must be defined by the admin and documented in the website, the admin can accept or reject the creation requests.

The data needed by the admin to create a territorial league is

## Territorial leagues is the main feature

As the territorial leagues are part of the system, those leagues do not need a creation request system. They are created by a script from the backend.
Territorial leagues length is a yearly season that each season there are new standings. We store data of the season, so we can compare with the previous ones.

### How a competition is linked to a territorial league

A competition is linked to the territorial league by using the zip code of the venue where it is celebrated. The link is automatic, unless the competition creator unmarks it in the competition creation/edit form. When the competition is created, the backend logic scans all territorial leagues that englobes the zip code submitted by the creator of the competition.

### Scoring method of the territorial leagues

The scoring method is the one proposed in @requirements_from_first_organizer.md file.


In the case we are going to allow users to request creation of leagues, the requests must be public, so that other users can vote for them. The admin should be able to create territorial leagues without a request.

Leagues

