import re
from typing import Optional, Tuple
from uuid import UUID
from sqlalchemy.orm import Session
from app.models import RoutingRule, Department, Category


def resolve_department_routing_detailed(
    db: Session,
    category_id: Optional[UUID] = None,
    subcategory_id: Optional[UUID] = None,
    category_name: Optional[str] = None,
) -> Tuple[Optional[UUID], str, str]:
    """
    Deterministically resolves an active department with decision path & reason:
    1. Active (category_id, subcategory_id) RoutingRule
    2. Active category_id RoutingRule
    3. Unambiguous keyword match across active departments (returns None on ambiguity/unmapped)
    """
    active_dept_ids = {
        d.id for d in db.query(Department).filter(Department.is_active == True).all()
    }
    if not active_dept_ids:
        return None, "unmapped", "No active departments available."

    # 1. Exact match on (category_id, subcategory_id)
    if category_id and subcategory_id:
        rules = (
            db.query(RoutingRule)
            .filter(
                RoutingRule.category_id == category_id,
                RoutingRule.subcategory_id == subcategory_id,
                RoutingRule.department_id.in_(active_dept_ids),
            )
            .order_by(RoutingRule.priority.desc())
            .all()
        )
        if rules:
            top_prio = rules[0].priority
            top_depts = {r.department_id for r in rules if r.priority == top_prio}
            if len(top_depts) > 1:
                return None, "ambiguous", "Multiple active subcategory routing rules have equal priority."
            return rules[0].department_id, "rule_subcategory", "Matched active category+subcategory routing rule."

    # 2. Match on category_id only
    if category_id:
        rules = (
            db.query(RoutingRule)
            .filter(
                RoutingRule.category_id == category_id,
                RoutingRule.subcategory_id.is_(None),
                RoutingRule.department_id.in_(active_dept_ids),
            )
            .order_by(RoutingRule.priority.desc())
            .all()
        )
        if rules:
            top_prio = rules[0].priority
            top_depts = {r.department_id for r in rules if r.priority == top_prio}
            if len(top_depts) > 1:
                return None, "ambiguous", "Multiple active category routing rules have equal priority."
            return rules[0].department_id, "rule_category", "Matched active category routing rule."

    # 3. Match category by name keyword against active departments
    cat_text = category_name or ""
    if not cat_text and category_id:
        cat_obj = db.query(Category).filter(Category.id == category_id).first()
        if cat_obj:
            cat_text = cat_obj.name

    if cat_text:
        cat_lower = cat_text.lower()
        departments = db.query(Department).filter(Department.is_active == True).all()
        matched: list[Department] = []
        for dept in departments:
            dept_lower = dept.name.lower()
            if any(term in dept_lower for term in ["facilities", "estate", "campus"]) and any(
                term in cat_lower for term in ["facility", "facilities", "campus", "estate", "maintenance", "electrical", "plumbing", "safety", "harassment", "security"]
            ):
                matched.append(dept)
            elif "academic" in dept_lower and "academic" in cat_lower:
                matched.append(dept)
            elif bool(re.search(r"\b(it|digital|information technology|computing)\b", dept_lower)) and any(
                term in cat_lower for term in ["it", "digital", "wifi", "network", "internet", "erp"]
            ):
                matched.append(dept)
            elif "hostel" in dept_lower and any(term in cat_lower for term in ["hostel", "residence", "mess", "dining"]):
                matched.append(dept)
            elif "finance" in dept_lower and any(term in cat_lower for term in ["finance", "fee", "account", "scholarship"]):
                matched.append(dept)

        if len(matched) == 1:
            return matched[0].id, "keyword_match", f"Unambiguous keyword match to {matched[0].name}."
        if len(matched) > 1:
            return None, "ambiguous", f"Ambiguous keyword match across {len(matched)} active departments."

    return None, "unmapped", "No matching active department rule found."


def resolve_department_routing(
    db: Session,
    category_id: Optional[UUID] = None,
    subcategory_id: Optional[UUID] = None,
    category_name: Optional[str] = None,
) -> Optional[UUID]:
    """Compatibility wrapper returning only the resolved department UUID."""
    dept_id, _, _ = resolve_department_routing_detailed(
        db=db,
        category_id=category_id,
        subcategory_id=subcategory_id,
        category_name=category_name,
    )
    return dept_id
