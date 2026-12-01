"""FindIt Item Matching Module using Strategy Pattern and Gaussian Scoring."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import date, datetime
import math
import re
from typing import Any, Dict, List, Literal, Mapping, Optional


@dataclass(frozen=True)
class ItemRecord:
    """Pure domain model representing an item record (DB-agnostic)."""

    item_id: int
    category_id: int
    location_id: int
    title: str
    description: str
    item_type: Literal["lost", "found"]
    event_date: date
    color: Optional[str] = None
    brand: Optional[str] = None
    building: Optional[str] = None
    status: str = "open"

    @classmethod
    def from_dict(cls, row: Mapping[str, Any]) -> "ItemRecord":
        """Build an ItemRecord from a database dictionary row."""
        raw_date = row["event_date"]
        if isinstance(raw_date, datetime):
            parsed_date = raw_date.date()
        elif isinstance(raw_date, str):
            parsed_date = date.fromisoformat(raw_date)
        else:
            parsed_date = raw_date

        return cls(
            item_id=int(row["item_id"]),
            category_id=int(row["category_id"]),
            location_id=int(row["location_id"]),
            title=str(row["title"]),
            description=str(row["description"]),
            item_type=row["item_type"],
            event_date=parsed_date,
            color=row.get("color"),
            brand=row.get("brand"),
            building=row.get("building"),
            status=str(row.get("status", "open")),
        )


@dataclass(frozen=True)
class MatchCandidate:
    """Represents a scored match result between a lost and a found item."""

    lost_item_id: int
    found_item_id: int
    score: float
    breakdown: Dict[str, float]


class MatchingStrategy(ABC):
    """Strategy interface for pluggable item matching algorithms."""

    @abstractmethod
    def calculate_score(self, lost_item: ItemRecord, found_item: ItemRecord) -> float:
        """Compute a similarity score between 0.0 and 100.0."""

    @abstractmethod
    def score_with_breakdown(
        self, lost_item: ItemRecord, found_item: ItemRecord
    ) -> Dict[str, float]:
        """Return individual criterion scores along with the total score."""


class GaussianRuleStrategy(MatchingStrategy):
    """
    Rule-based scoring strategy using Gaussian (bell curve) kernels
    for continuous distance metrics (date difference and text dissimilarity).
    """

    STOP_WORDS = {
        "the", "a", "an", "in", "on", "at", "my", "i", "lost", "found",
        "is", "was", "with", "and", "or", "for", "to", "of",
    }

    def __init__(
        self,
        weight_location: float = 25.0,
        weight_color: float = 15.0,
        weight_brand: float = 15.0,
        weight_date: float = 20.0,
        weight_text: float = 25.0,
        sigma_date_days: float = 3.0,
        sigma_text_dist: float = 0.45,
        pre_loss_tolerance_days: int = 1,
    ) -> None:
        total_weight = (
            weight_location + weight_color + weight_brand + weight_date + weight_text
        )
        if not math.isclose(total_weight, 100.0, rel_tol=1e-5):
            raise ValueError(f"Weights must sum to 100.0, got {total_weight}")

        self.weight_location = weight_location
        self.weight_color = weight_color
        self.weight_brand = weight_brand
        self.weight_date = weight_date
        self.weight_text = weight_text
        self.sigma_date_days = sigma_date_days
        self.sigma_text_dist = sigma_text_dist
        self.pre_loss_tolerance_days = pre_loss_tolerance_days

    @staticmethod
    def _gaussian_kernel(distance: float, peak_weight: float, sigma: float) -> float:
        """Bell curve scoring: peaks at peak_weight when distance == 0."""
        if sigma <= 0:
            return peak_weight if distance == 0 else 0.0
        return peak_weight * math.exp(-((distance ** 2) / (2.0 * (sigma ** 2))))

    @classmethod
    def _tokenize(cls, text: str) -> set[str]:
        tokens = re.findall(r"[^\W_]+", text.lower())
        return {t for t in tokens if len(t) > 1 and t not in cls.STOP_WORDS}

    def _score_location(self, lost: ItemRecord, found: ItemRecord) -> float:
        if lost.location_id == found.location_id:
            return self.weight_location
        if (
            lost.building
            and found.building
            and lost.building.strip().lower() != "unknown"
            and lost.building.strip().lower() == found.building.strip().lower()
        ):
            return self.weight_location * 0.5
        return 0.0

    def _score_color(self, lost: ItemRecord, found: ItemRecord) -> float:
        if not lost.color or not found.color:
            return self.weight_color * 0.3
        if lost.color.strip().lower() == found.color.strip().lower():
            return self.weight_color
        return 0.0

    def _score_brand(self, lost: ItemRecord, found: ItemRecord) -> float:
        if not lost.brand or not found.brand:
            return self.weight_brand * 0.3
        if lost.brand.strip().lower() == found.brand.strip().lower():
            return self.weight_brand
        return 0.0

    def _score_date(self, lost: ItemRecord, found: ItemRecord) -> float:
        delta_days = (found.event_date - lost.event_date).days
        if delta_days < -self.pre_loss_tolerance_days:
            return 0.0
        return self._gaussian_kernel(
            distance=abs(delta_days),
            peak_weight=self.weight_date,
            sigma=self.sigma_date_days,
        )

    def _score_text(self, lost: ItemRecord, found: ItemRecord) -> float:
        lost_tokens = self._tokenize(f"{lost.title} {lost.description}")
        found_tokens = self._tokenize(f"{found.title} {found.description}")

        if not lost_tokens or not found_tokens:
            return 0.0

        intersection = len(lost_tokens & found_tokens)
        if intersection == 0:
            return 0.0

        union = len(lost_tokens | found_tokens)
        jaccard_sim = intersection / union
        distance = 1.0 - jaccard_sim

        return self._gaussian_kernel(
            distance=distance,
            peak_weight=self.weight_text,
            sigma=self.sigma_text_dist,
        )

    def score_with_breakdown(
        self, lost_item: ItemRecord, found_item: ItemRecord
    ) -> Dict[str, float]:
        if lost_item.item_type != "lost" or found_item.item_type != "found":
            raise ValueError("Expected one 'lost' item and one 'found' item.")

        if lost_item.category_id != found_item.category_id:
            return {
                "location": 0.0,
                "color": 0.0,
                "brand": 0.0,
                "date": 0.0,
                "text": 0.0,
                "total": 0.0,
            }

        loc_score = self._score_location(lost_item, found_item)
        color_score = self._score_color(lost_item, found_item)
        brand_score = self._score_brand(lost_item, found_item)
        date_score = self._score_date(lost_item, found_item)
        text_score = self._score_text(lost_item, found_item)

        raw_total = loc_score + color_score + brand_score + date_score + text_score
        clamped_total = max(0.0, min(100.0, round(raw_total, 2)))

        return {
            "location": round(loc_score, 2),
            "color": round(color_score, 2),
            "brand": round(brand_score, 2),
            "date": round(date_score, 2),
            "text": round(text_score, 2),
            "total": clamped_total,
        }

    def calculate_score(self, lost_item: ItemRecord, found_item: ItemRecord) -> float:
        return self.score_with_breakdown(lost_item, found_item)["total"]


class StrictGaussianStrategy(GaussianRuleStrategy):
    """Narrow bell curve (low variance): prioritizes exact time, brand, and location."""

    def __init__(self) -> None:
        super().__init__(
            weight_location=30.0,
            weight_color=15.0,
            weight_brand=20.0,
            weight_date=20.0,
            weight_text=15.0,
            sigma_date_days=1.5,
            sigma_text_dist=0.35,
            pre_loss_tolerance_days=0,
        )


class RelaxedGaussianStrategy(GaussianRuleStrategy):
    """Wide bell curve (high variance): tolerant to delayed reports and missing attributes."""

    def __init__(self) -> None:
        super().__init__(
            weight_location=20.0,
            weight_color=15.0,
            weight_brand=10.0,
            weight_date=25.0,
            weight_text=30.0,
            sigma_date_days=7.0,
            sigma_text_dist=0.60,
            pre_loss_tolerance_days=2,
        )


class MatchingEngine:
    """Context class that executes a pluggable MatchingStrategy."""

    def __init__(
        self, strategy: Optional[MatchingStrategy] = None, min_threshold: float = 50.0
    ) -> None:
        self._strategy: MatchingStrategy = strategy or GaussianRuleStrategy()
        self.min_threshold = min_threshold

    @property
    def strategy(self) -> MatchingStrategy:
        return self._strategy

    def set_strategy(self, strategy: MatchingStrategy) -> None:
        """Swap matching strategy at runtime without modifying calling code."""
        self._strategy = strategy

    def find_matches(
        self, lost_item: ItemRecord, candidate_items: List[ItemRecord]
    ) -> List[MatchCandidate]:
        results: List[MatchCandidate] = []

        for candidate in candidate_items:
            if candidate.item_type != "found" or candidate.status not in("open","matched"):
                continue
            if candidate.item_id == lost_item.item_id:
                continue

            breakdown = self._strategy.score_with_breakdown(lost_item, candidate)
            total_score = breakdown["total"]

            if total_score >= self.min_threshold:
                results.append(
                    MatchCandidate(
                        lost_item_id=lost_item.item_id,
                        found_item_id=candidate.item_id,
                        score=total_score,
                        breakdown=breakdown,
                    )
                )

        results.sort(key=lambda m: m.score, reverse=True)
        return results