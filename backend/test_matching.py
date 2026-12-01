"""Unit tests for FindIt Matching Module (Issue #7)."""

from datetime import date
import pytest
from matching import (
    GaussianRuleStrategy,
    ItemRecord,
    MatchingEngine,
    RelaxedGaussianStrategy,
    StrictGaussianStrategy,
)


def test_exact_match_hits_peak_score():
    lost = ItemRecord(
        item_id=1,
        category_id=7,
        location_id=1,
        building="Unknown",
        title="Black Wallet",
        description="I lost my black wallet in the library.",
        item_type="lost",
        color="Black",
        brand="Levis",
        event_date=date(2026, 11, 27),
    )
    found = ItemRecord(
        item_id=2,
        category_id=7,
        location_id=1,
        building="Unknown",
        title="Black Wallet",
        description="I found a black wallet in the library.",
        item_type="found",
        color="Black",
        brand="Levis",
        event_date=date(2026, 11, 27),
    )

    engine = MatchingEngine(strategy=GaussianRuleStrategy())
    matches = engine.find_matches(lost, [found])

    assert len(matches) == 1
    assert matches[0].score == 100.0


def test_category_mismatch_returns_zero():
    lost = ItemRecord(
        item_id=1,
        category_id=1,
        location_id=1,
        title="Black Phone",
        description="Black smartphone",
        item_type="lost",
        color="Black",
        event_date=date(2026, 11, 27),
    )
    found = ItemRecord(
        item_id=2,
        category_id=7,
        location_id=1,
        title="Black Phone Case",
        description="Black smartphone case",
        item_type="found",
        color="Black",
        event_date=date(2026, 11, 27),
    )

    assert GaussianRuleStrategy().calculate_score(lost, found) == 0.0


def test_same_building_gives_partial_location_score():
    lost = ItemRecord(
        item_id=1,
        category_id=1,
        location_id=10,
        building="Engineering Block",
        title="Charger",
        description="USB-C laptop charger",
        item_type="lost",
        event_date=date(2026, 11, 27),
    )
    found_same_building = ItemRecord(
        item_id=2,
        category_id=1,
        location_id=11,
        building="Engineering Block",
        title="Charger",
        description="USB-C laptop charger",
        item_type="found",
        event_date=date(2026, 11, 27),
    )

    strategy = GaussianRuleStrategy(weight_location=25.0)
    breakdown = strategy.score_with_breakdown(lost, found_same_building)
    assert breakdown["location"] == 12.5


def test_gaussian_variance_controls_strictness_and_strategy_swap():
    lost = ItemRecord(
        item_id=1,
        category_id=1,
        location_id=1,
        title="Wireless Earbuds",
        description="White wireless earbuds case",
        item_type="lost",
        color="White",
        brand="Apple",
        event_date=date(2026, 11, 20),
    )
    found_4_days_later = ItemRecord(
        item_id=2,
        category_id=1,
        location_id=1,
        title="Wireless Earbuds",
        description="White wireless earbuds case",
        item_type="found",
        color="White",
        brand="Apple",
        event_date=date(2026, 11, 24),
    )

    engine = MatchingEngine(strategy=StrictGaussianStrategy(), min_threshold=0.0)
    strict_score = engine.find_matches(lost, [found_4_days_later])[0].score

    engine.set_strategy(RelaxedGaussianStrategy())
    relaxed_score = engine.find_matches(lost, [found_4_days_later])[0].score

    assert relaxed_score > strict_score


def test_found_before_lost_beyond_tolerance_gets_zero_date_score():
    lost = ItemRecord(
        item_id=1,
        category_id=2,
        location_id=2,
        title="Calculus Book",
        description="Blue calculus textbook",
        item_type="lost",
        color="Blue",
        event_date=date(2026, 11, 27),
    )
    found_too_early = ItemRecord(
        item_id=2,
        category_id=2,
        location_id=2,
        title="Calculus Book",
        description="Blue calculus textbook",
        item_type="found",
        color="Blue",
        event_date=date(2026, 11, 20),
    )

    breakdown = GaussianRuleStrategy().score_with_breakdown(lost, found_too_early)
    assert breakdown["date"] == 0.0


def test_engine_filters_closed_items_and_sorts_descending():
    lost = ItemRecord(
        item_id=1,
        category_id=7,
        location_id=1,
        title="Black Wallet",
        description="Black leather wallet",
        item_type="lost",
        color="Black",
        event_date=date(2026, 11, 27),
    )
    exact_open = ItemRecord(
        item_id=2,
        category_id=7,
        location_id=1,
        title="Black Wallet",
        description="Black leather wallet",
        item_type="found",
        color="Black",
        event_date=date(2026, 11, 27),
        status="open",
    )
    partial_open = ItemRecord(
        item_id=3,
        category_id=7,
        location_id=2,
        title="Wallet",
        description="Dark wallet",
        item_type="found",
        color="Black",
        event_date=date(2026, 11, 28),
        status="open",
    )
    already_returned = ItemRecord(
        item_id=4,
        category_id=7,
        location_id=1,
        title="Black Wallet",
        description="Black leather wallet",
        item_type="found",
        color="Black",
        event_date=date(2026, 11, 27),
        status="returned",
    )

    engine = MatchingEngine(min_threshold=40.0)
    matches = engine.find_matches(lost, [partial_open, already_returned, exact_open])

    assert [m.found_item_id for m in matches] == [2, 3]
    assert matches[0].score > matches[1].score


def test_from_dict_parses_db_row():
    row = {
        "item_id": 5,
        "category_id": 7,
        "location_id": 1,
        "title": "Black Wallet",
        "description": "Found in library",
        "item_type": "found",
        "color": "Black",
        "brand": None,
        "building": "Main",
        "event_date": "2026-11-27",
        "status": "open",
    }
    record = ItemRecord.from_dict(row)
    assert record.item_id == 5
    assert record.event_date == date(2026, 11, 27)
    assert record.building == "Main"


def test_invalid_weights_raise_value_error():
    with pytest.raises(ValueError):
        GaussianRuleStrategy(weight_location=50.0, weight_text=60.0)

def test_matched_found_items_remain_eligible_candidates():
    lost = ItemRecord(
        item_id=10,
        category_id=7,
        location_id=1,
        title="Black Wallet",
        description="Black leather wallet",
        item_type="lost",
        color="Black",
        event_date=date(2026, 11, 27),
    )
    already_matched_found = ItemRecord(
        item_id=11,
        category_id=7,
        location_id=1,
        title="Black Wallet",
        description="Black leather wallet",
        item_type="found",
        color="Black",
        event_date=date(2026, 11, 27),
        status="matched",
    )

    engine = MatchingEngine()
    matches = engine.find_matches(lost, [already_matched_found])
    assert len(matches) == 1
    assert matches[0].found_item_id == 11