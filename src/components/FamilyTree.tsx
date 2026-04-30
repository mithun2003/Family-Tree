import React, { useCallback, useMemo, useState } from 'react';
import ReactFlow, { Background, BackgroundVariant, Controls, MiniMap, Node, Panel, Viewport } from 'reactflow';
import 'reactflow/dist/style.css';
import PersonNode, { PersonNodeData } from './PersonNode';
import { Person, Relationship } from '../lib/supabase';

const nodeTypes = {
  person: PersonNode,
};

interface FamilyTreeProps {
  persons: Person[];
  relationships: Relationship[];
  isAdmin?: boolean;
  onAddRelative?: (personId: string, type: 'PARENT' | 'SPOUSE' | 'CHILD' | 'SIBLING') => void;
  onPersonClick?: (person: Person) => void;
}

type UnitType = 'couple' | 'single-parent' | 'single';

interface FamilyUnit {
  id: string;
  type: UnitType;
  members: string[];
}

interface FamilyIndexes {
  personById: Map<string, Person>;
  spousePairs: Array<[string, string]>;
  parentsByChild: Map<string, string[]>;
  childrenByParent: Map<string, string[]>;
}

interface FamilyLayoutModel {
  units: FamilyUnit[];
  unitById: Map<string, FamilyUnit>;
  personToUnit: Map<string, string>;
  primaryParentByUnit: Map<string, string>;
  primaryParentUnitByPerson: Map<string, string>;
  childrenByUnit: Map<string, string[]>;
  unitLevel: Map<string, number>;
  unitCenterX: Map<string, number>;
}

interface ConnectorSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: 'parent' | 'spouse';
}

interface RenderModel {
  nodes: Node<PersonNodeData>[];
  connectors: ConnectorSegment[];
}

const NODE_WIDTH = 200;
const NODE_HEIGHT = 176;
const SPOUSE_GAP = 8;   // Reduced from 20 - spouses sit extremely close as one unit
const CHILD_GAP = 16;   // Reduced from 32 - extremely tight sibling packing
const ROOT_GAP = 24;    // Reduced from 60 - ancestor rows ultra-compressed
const LEVEL_GAP = 240;  // Reduced from 280 - more compact vertical spacing
const TOP_ANCHOR_OFFSET = 24;
const BOTTOM_ANCHOR_OFFSET = 24;
const CONNECTOR_DROP = 32; // Reduced from 40
const CONNECTOR_BAR_GAP = 28; // Reduced from 32

const PARENT_STROKE = '#6366f1';
const SPOUSE_STROKE = '#6366f1';

const personSort = (a: Person, b: Person) => {
  const aGenderRank = a.gender === 'M' ? 0 : a.gender === 'F' ? 1 : 2;
  const bGenderRank = b.gender === 'M' ? 0 : b.gender === 'F' ? 1 : 2;
  if (aGenderRank !== bGenderRank) return aGenderRank - bGenderRank;
  const aName = `${a.first_name} ${a.last_name || ''}`.trim().toLowerCase();
  const bName = `${b.first_name} ${b.last_name || ''}`.trim().toLowerCase();
  if (aName !== bName) return aName.localeCompare(bName);
  return a.id.localeCompare(b.id);
};

const birthYearValue = (birthDate: string | null) => {
  if (!birthDate) return Number.POSITIVE_INFINITY;
  const timestamp = Date.parse(birthDate);
  return Number.isNaN(timestamp) ? Number.POSITIVE_INFINITY : timestamp;
};

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function buildDataLayer(persons: Person[], relationships: Relationship[]): FamilyIndexes {
  const personById = new Map(persons.map((person) => [person.id, person]));

  const spouseSet = new Set<string>();
  const parentSetsByChild = new Map<string, Set<string>>();
  const childSetsByParent = new Map<string, Set<string>>();

  for (const relationship of relationships) {
    if (!personById.has(relationship.person_id) || !personById.has(relationship.related_person_id)) continue;

    if (relationship.relationship_type === 'SPOUSE') {
      spouseSet.add(pairKey(relationship.person_id, relationship.related_person_id));
      continue;
    }

    if (relationship.relationship_type === 'PARENT') {
      if (!parentSetsByChild.has(relationship.related_person_id)) {
        parentSetsByChild.set(relationship.related_person_id, new Set());
      }
      parentSetsByChild.get(relationship.related_person_id)!.add(relationship.person_id);

      if (!childSetsByParent.has(relationship.person_id)) {
        childSetsByParent.set(relationship.person_id, new Set());
      }
      childSetsByParent.get(relationship.person_id)!.add(relationship.related_person_id);
    }
  }

  const spousePairs = [...spouseSet]
    .map((key) => key.split('|') as [string, string])
    .sort((a, b) => {
      const leftDiff = personSort(personById.get(a[0])!, personById.get(b[0])!);
      if (leftDiff !== 0) return leftDiff;
      return personSort(personById.get(a[1])!, personById.get(b[1])!);
    });

  const parentsByChild = new Map<string, string[]>();
  for (const [childId, parentSet] of parentSetsByChild.entries()) {
    parentsByChild.set(
      childId,
      [...parentSet].sort((a, b) => personSort(personById.get(a)!, personById.get(b)!))
    );
  }

  const childrenByParent = new Map<string, string[]>();
  for (const [parentId, childSet] of childSetsByParent.entries()) {
    childrenByParent.set(
      parentId,
      [...childSet].sort((a, b) => personSort(personById.get(a)!, personById.get(b)!))
    );
  }

  return {
    personById,
    spousePairs,
    parentsByChild,
    childrenByParent,
  };
}

function buildUnitSortKeyFactory(units: FamilyUnit[], personById: Map<string, Person>) {
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  return (unitId: string) => {
    const unit = unitById.get(unitId)!;
    return unit.members
      .map((memberId) => {
        const person = personById.get(memberId)!;
        return `${person.first_name} ${person.last_name || ''}`.trim().toLowerCase();
      })
      .join('|');
  };
}

function buildLayoutLayer(indexes: FamilyIndexes): FamilyLayoutModel {
  const sortedPersons = [...indexes.personById.values()].sort(personSort);
  const assigned = new Set<string>();
  const units: FamilyUnit[] = [];
  const personToUnit = new Map<string, string>();

  const addUnit = (type: UnitType, members: string[]) => {
    const normalized = [...members].sort((a, b) => personSort(indexes.personById.get(a)!, indexes.personById.get(b)!));
    const id = `unit__${normalized.join('__')}`;
    units.push({ id, type, members: normalized });
    normalized.forEach((memberId) => {
      assigned.add(memberId);
      personToUnit.set(memberId, id);
    });
  };

  for (const child of sortedPersons) {
    const parents = indexes.parentsByChild.get(child.id) || [];
    if (parents.length < 2) continue;
    if (assigned.has(parents[0]) || assigned.has(parents[1])) continue;
    addUnit('couple', [parents[0], parents[1]]);
  }

  for (const [left, right] of indexes.spousePairs) {
    if (assigned.has(left) || assigned.has(right)) continue;
    addUnit('couple', [left, right]);
  }

  for (const person of sortedPersons) {
    if (assigned.has(person.id)) continue;
    const hasChildren = (indexes.childrenByParent.get(person.id) || []).length > 0;
    addUnit(hasChildren ? 'single-parent' : 'single', [person.id]);
  }

  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const unitSortKey = buildUnitSortKeyFactory(units, indexes.personById);

  const primaryParentUnitByPerson = new Map<string, string>();
  for (const person of sortedPersons) {
    const parentIds = indexes.parentsByChild.get(person.id) || [];
    if (parentIds.length === 0) continue;

    if (parentIds.length >= 2) {
      const parentSet = new Set(parentIds);
      const directFamilyUnit = units.find((unit) => unit.members.filter((memberId) => parentSet.has(memberId)).length >= 2);
      if (directFamilyUnit) {
        primaryParentUnitByPerson.set(person.id, directFamilyUnit.id);
        continue;
      }
    }

    const votes = new Map<string, number>();
    for (const parentId of parentIds) {
      const parentUnitId = personToUnit.get(parentId);
      if (!parentUnitId) continue;
      votes.set(parentUnitId, (votes.get(parentUnitId) || 0) + 1);
    }
    const winner = [...votes.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const keyDiff = unitSortKey(a[0]).localeCompare(unitSortKey(b[0]));
      if (keyDiff !== 0) return keyDiff;
      return a[0].localeCompare(b[0]);
    })[0]?.[0];
    if (winner) primaryParentUnitByPerson.set(person.id, winner);
  }

  const primaryParentByUnit = new Map<string, string>();
  for (const unit of units) {
    const votes = new Map<string, number>();
    for (const memberId of unit.members) {
      const parentUnitId = primaryParentUnitByPerson.get(memberId);
      if (!parentUnitId || parentUnitId === unit.id) continue;
      votes.set(parentUnitId, (votes.get(parentUnitId) || 0) + 1);
    }
    const winner = [...votes.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const keyDiff = unitSortKey(a[0]).localeCompare(unitSortKey(b[0]));
      if (keyDiff !== 0) return keyDiff;
      return a[0].localeCompare(b[0]);
    })[0]?.[0];
    if (winner) primaryParentByUnit.set(unit.id, winner);
  }

  const childrenByUnit = new Map<string, string[]>();
  for (const unit of units) childrenByUnit.set(unit.id, []);
  for (const [childUnitId, parentUnitId] of primaryParentByUnit.entries()) {
    childrenByUnit.get(parentUnitId)!.push(childUnitId);
  }
  for (const [unitId, childIds] of childrenByUnit.entries()) {
    childIds.sort((a, b) => {
      const childUnitA = unitById.get(a)!;
      const childUnitB = unitById.get(b)!;
      const lineageA =
        childUnitA.members.find((memberId) => primaryParentUnitByPerson.get(memberId) === unitId) || childUnitA.members[0];
      const lineageB =
        childUnitB.members.find((memberId) => primaryParentUnitByPerson.get(memberId) === unitId) || childUnitB.members[0];

      const personA = indexes.personById.get(lineageA)!;
      const personB = indexes.personById.get(lineageB)!;
      const birthDiff = birthYearValue(personA.birth_date) - birthYearValue(personB.birth_date);
      if (birthDiff !== 0) return birthDiff;

      const keyDiff = unitSortKey(a).localeCompare(unitSortKey(b));
      if (keyDiff !== 0) return keyDiff;
      return a.localeCompare(b);
    });
    childrenByUnit.set(unitId, childIds);
  }

  const visualWidth = (unitId: string) => {
    const unit = unitById.get(unitId)!;
    return unit.members.length === 2 ? NODE_WIDTH * 2 + SPOUSE_GAP : NODE_WIDTH;
  };

  const widthMemo = new Map<string, number>();
  const widthStack = new Set<string>();
  const subtreeWidth = (unitId: string): number => {
    if (widthMemo.has(unitId)) return widthMemo.get(unitId)!;
    if (widthStack.has(unitId)) return visualWidth(unitId);
    widthStack.add(unitId);
    const children = childrenByUnit.get(unitId) || [];
    const childrenWidth =
      children.length === 0
        ? 0
        : children.reduce((sum, childId) => sum + subtreeWidth(childId), 0) + CHILD_GAP * Math.max(0, children.length - 1);
    const width = Math.max(visualWidth(unitId), childrenWidth);
    widthMemo.set(unitId, width);
    widthStack.delete(unitId);
    return width;
  };

  // CORE FIX: Identify spouse-parent branches and their associated couple units
  const spouseParentUnits = new Map<string, string[]>(); // unitId -> [leftParentUnit?, rightParentUnit?]
  const attachedParentUnits = new Set<string>(); // units that are spouse-parent branches or their ancestors

  for (const unit of units) {
    if (unit.type !== 'couple') continue;
    const [leftMemberId, rightMemberId] = unit.members;

    const leftParentUnit = primaryParentUnitByPerson.get(leftMemberId);
    const rightParentUnit = primaryParentUnitByPerson.get(rightMemberId);

    const parentBranches = [];
    if (leftParentUnit && leftParentUnit !== unit.id) {
      parentBranches.push(leftParentUnit);
      // Mark all ancestors of this parent unit as attached
      let current = leftParentUnit;
      const seen = new Set<string>();
      while (current && !seen.has(current)) {
        seen.add(current);
        attachedParentUnits.add(current);
        current = primaryParentByUnit.get(current);
      }
    }
    if (rightParentUnit && rightParentUnit !== unit.id) {
      parentBranches.push(rightParentUnit);
      // Mark all ancestors of this parent unit as attached
      let current = rightParentUnit;
      const seen = new Set<string>();
      while (current && !seen.has(current)) {
        seen.add(current);
        attachedParentUnits.add(current);
        current = primaryParentByUnit.get(current);
      }
    }
    if (parentBranches.length > 0) {
      spouseParentUnits.set(unit.id, parentBranches);
    }
  }

  const roots = units
    .filter((unit) => !primaryParentByUnit.has(unit.id) && !attachedParentUnits.has(unit.id))
    .map((unit) => unit.id)
    .sort((a, b) => {
      const keyDiff = unitSortKey(a).localeCompare(unitSortKey(b));
      if (keyDiff !== 0) return keyDiff;
      return a.localeCompare(b);
    });

  const placed = new Set<string>();
  const unitCenterX = new Map<string, number>();
  const unitLevel = new Map<string, number>();
  const spouseColumnX = new Map<string, { left: number; right: number }>(); // for couple units, track where each spouse is

  const placeUnit = (unitId: string, leftX: number, level: number) => {
    if (placed.has(unitId)) return;
    placed.add(unitId);
    const width = subtreeWidth(unitId);
    const centerX = leftX + width / 2;
    unitCenterX.set(unitId, centerX);
    unitLevel.set(unitId, level);

    // If this is a couple unit, record spouse column positions for parent attachment
    const unit = unitById.get(unitId);
    if (unit && unit.type === 'couple' && unit.members.length === 2) {
      const spouseOffset = (NODE_WIDTH + SPOUSE_GAP) / 2;
      const leftX_ = centerX - spouseOffset;
      const rightX = centerX + spouseOffset;
      spouseColumnX.set(unitId, { left: leftX_, right: rightX });
    }

    const children = childrenByUnit.get(unitId) || [];
    if (children.length === 0) return;
    const childrenTotal =
      children.reduce((sum, childId) => sum + subtreeWidth(childId), 0) + CHILD_GAP * Math.max(0, children.length - 1);
    let cursor = centerX - childrenTotal / 2;
    for (const childId of children) {
      placeUnit(childId, cursor, level + 1);
      cursor += subtreeWidth(childId) + CHILD_GAP;
    }
  };

  let cursor = 0;
  for (const rootId of roots) {
    const width = subtreeWidth(rootId);
    placeUnit(rootId, cursor, 0);
    cursor += width + ROOT_GAP;
  }
  for (const unit of units) {
    if (placed.has(unit.id)) continue;
    const width = subtreeWidth(unit.id);
    placeUnit(unit.id, cursor, 0);
    cursor += width + ROOT_GAP;
  }

  // Place spouse-parent branches compactly above their spouse's column
  // First, compute the full ancestry chain for each spouse-parent branch
  const ancestorsBySpouseParent = new Map<string, string[]>(); // parentUnitId -> [ancestor1, ancestor2, ..., root]

  for (const [coupleUnitId, parentUnits] of spouseParentUnits.entries()) {
    for (const parentUnitId of parentUnits) {
      if (!parentUnitId || ancestorsBySpouseParent.has(parentUnitId)) continue;

      const chain: string[] = [];
      let current = parentUnitId;
      const seen = new Set<string>();
      while (current && !seen.has(current)) {
        seen.add(current);
        chain.push(current);
        current = primaryParentByUnit.get(current);
      }
      ancestorsBySpouseParent.set(parentUnitId, chain.reverse());
    }
  }

  // Place spouse-parent branches as tightly packed sibling groups (not centered on individual spouse columns)
  // Group parent units by level for batch sibling packing
  const parentUnitsByLevel = new Map<number, string[]>(); // level -> [unitIds]

  for (const [coupleUnitId, parentUnits] of spouseParentUnits.entries()) {
    for (const parentUnitId of parentUnits) {
      if (!parentUnitId || placed.has(parentUnitId)) continue;

      const ancestors = ancestorsBySpouseParent.get(parentUnitId) || [parentUnitId];

      // Record all ancestors at their levels
      for (let j = 0; j < ancestors.length; j++) {
        const unitId = ancestors[j];
        const level = -1 - (ancestors.length - 1 - j);

        if (!parentUnitsByLevel.has(level)) {
          parentUnitsByLevel.set(level, []);
        }
        if (!parentUnitsByLevel.get(level)!.includes(unitId)) {
          parentUnitsByLevel.get(level)!.push(unitId);
        }
      }
    }
  }

  // For each level, pack sibling parent units tightly left-to-right based on their target couple positions
  for (const [level, unitIds] of parentUnitsByLevel.entries()) {
    // Build list of units with their target X positions (average of their spouse targets)
    const unitsByX: { unitId: string; targetX: number }[] = [];
    for (const unitId of unitIds) {
      if (placed.has(unitId)) continue;

      // Find which spouse(s) this unit is a parent of
      let targetX = 0;
      let count = 0;
      for (const [coupleUnitId, parentUnits] of spouseParentUnits.entries()) {
        const columns = spouseColumnX.get(coupleUnitId);
        if (!columns) continue;

        for (let i = 0; i < parentUnits.length; i++) {
          const directParentUnitId = parentUnits[i];
          const ancestors = ancestorsBySpouseParent.get(directParentUnitId) || [directParentUnitId];
          if (ancestors.includes(unitId)) {
            // Add the target spouse column X for this parent branch
            const spouseX = i === 0 ? columns.left : columns.right;
            targetX += spouseX;
            count += 1;
          }
        }
      }
      if (count > 0) {
        targetX /= count;
      }
      unitsByX.push({ unitId, targetX });
    }

    // Sort by target X position and pack left-to-right with minimal gap
    unitsByX.sort((a, b) => (a.targetX !== b.targetX ? a.targetX - b.targetX : a.unitId.localeCompare(b.unitId)));

    let packCursor = 0;
    for (const { unitId } of unitsByX) {
      if (placed.has(unitId)) continue;
      const width = subtreeWidth(unitId);
      placeUnit(unitId, packCursor, level);
      packCursor += width + CHILD_GAP; // Use CHILD_GAP for tight sibling packing
    }
  }



  return {
    units,
    unitById,
    personToUnit,
    primaryParentByUnit,
    primaryParentUnitByPerson,
    childrenByUnit,
    unitLevel,
    unitCenterX,
  };
}

function buildRenderLayer(
  persons: Person[],
  relationships: Relationship[],
  isAdmin?: boolean,
  onAddRelative?: (personId: string, type: 'PARENT' | 'SPOUSE' | 'CHILD' | 'SIBLING') => void
): RenderModel {
  if (persons.length === 0) return { nodes: [], connectors: [] };

  const indexes = buildDataLayer(persons, relationships);
  const layout = buildLayoutLayer(indexes);
  const personWithParents = new Set(relationships.filter((r) => r.relationship_type === 'PARENT').map((r) => r.related_person_id));

  const nodes: Node<PersonNodeData>[] = [];
  const connectors: ConnectorSegment[] = [];

  const anchorByPerson = new Map<string, { x: number; topAnchorY: number; bottomY: number }>();
  const descendantAnchorByUnit = new Map<string, { x: number; y: number }>();
  const connectorChildrenByUnit = new Map<string, Set<string>>();

  for (const unit of layout.units) {
    const centerX = layout.unitCenterX.get(unit.id)!;
    const level = layout.unitLevel.get(unit.id)!;
    const yTop = level * LEVEL_GAP;

    if (unit.members.length === 1) {
      const personId = unit.members[0];
      const person = indexes.personById.get(personId)!;
      nodes.push({
        id: person.id,
        type: 'person',
        data: {
          label: `${person.first_name} ${person.last_name || ''}`,
          firstName: person.first_name,
          lastName: person.last_name,
          gender: person.gender,
          isLiving: person.is_living,
          birthDate: person.birth_date || undefined,
          deathDate: person.death_date || undefined,
          imageUrl: person.profile_image_url,
          email: person.is_living ? person.email || '' : '',
          isSingle: !!person.is_single,
          hasParents: personWithParents.has(person.id),
          isAdmin,
          onAddRelative,
        },
        position: { x: centerX - NODE_WIDTH / 2, y: yTop },
        draggable: false,
      });

      anchorByPerson.set(person.id, {
        x: centerX,
        topAnchorY: yTop - TOP_ANCHOR_OFFSET,
        bottomY: yTop + NODE_HEIGHT,
      });
      if (layout.primaryParentByUnit.has(unit.id)) {
        connectors.push({
          id: `person-top-stem__${person.id}`,
          x1: centerX,
          y1: yTop - TOP_ANCHOR_OFFSET,
          x2: centerX,
          y2: yTop,
          color: 'parent',
        });
      }
      descendantAnchorByUnit.set(unit.id, { x: centerX, y: yTop + NODE_HEIGHT + BOTTOM_ANCHOR_OFFSET });
      continue;
    }

    const [leftId, rightId] = unit.members;
    const leftPerson = indexes.personById.get(leftId)!;
    const rightPerson = indexes.personById.get(rightId)!;

    const leftX = centerX - (NODE_WIDTH + SPOUSE_GAP) / 2;
    const rightX = centerX + (NODE_WIDTH + SPOUSE_GAP) / 2;

    nodes.push(
      {
        id: leftPerson.id,
        type: 'person',
        data: {
          label: `${leftPerson.first_name} ${leftPerson.last_name || ''}`,
          firstName: leftPerson.first_name,
          lastName: leftPerson.last_name,
          gender: leftPerson.gender,
          isLiving: leftPerson.is_living,
          birthDate: leftPerson.birth_date || undefined,
          deathDate: leftPerson.death_date || undefined,
          imageUrl: leftPerson.profile_image_url,
          email: leftPerson.is_living ? leftPerson.email || '' : '',
          isSingle: !!leftPerson.is_single,
          hasParents: personWithParents.has(leftPerson.id),
          isAdmin,
          onAddRelative,
        },
        position: { x: leftX - NODE_WIDTH / 2, y: yTop },
        draggable: false,
      },
      {
        id: rightPerson.id,
        type: 'person',
        data: {
          label: `${rightPerson.first_name} ${rightPerson.last_name || ''}`,
          firstName: rightPerson.first_name,
          lastName: rightPerson.last_name,
          gender: rightPerson.gender,
          isLiving: rightPerson.is_living,
          birthDate: rightPerson.birth_date || undefined,
          deathDate: rightPerson.death_date || undefined,
          imageUrl: rightPerson.profile_image_url,
          email: rightPerson.is_living ? rightPerson.email || '' : '',
          isSingle: !!rightPerson.is_single,
          hasParents: personWithParents.has(rightPerson.id),
          isAdmin,
          onAddRelative,
        },
        position: { x: rightX - NODE_WIDTH / 2, y: yTop },
        draggable: false,
      }
    );

    anchorByPerson.set(leftPerson.id, {
      x: leftX,
      topAnchorY: yTop - TOP_ANCHOR_OFFSET,
      bottomY: yTop + NODE_HEIGHT,
    });
    anchorByPerson.set(rightPerson.id, {
      x: rightX,
      topAnchorY: yTop - TOP_ANCHOR_OFFSET,
      bottomY: yTop + NODE_HEIGHT,
    });
    if (personWithParents.has(leftPerson.id)) {
      connectors.push({
        id: `person-top-stem__${leftPerson.id}`,
        x1: leftX,
        y1: yTop - TOP_ANCHOR_OFFSET,
        x2: leftX,
        y2: yTop,
        color: 'parent',
      });
    }
    if (personWithParents.has(rightPerson.id)) {
      connectors.push({
        id: `person-top-stem__${rightPerson.id}`,
        x1: rightX,
        y1: yTop - TOP_ANCHOR_OFFSET,
        x2: rightX,
        y2: yTop,
        color: 'parent',
      });
    }

    const parentBarY = yTop + NODE_HEIGHT + BOTTOM_ANCHOR_OFFSET;
    connectors.push(
      {
        id: `spouse-parent-bar__${unit.id}`,
        x1: leftX,
        y1: parentBarY,
        x2: rightX,
        y2: parentBarY,
        color: 'spouse',
      },
      {
        id: `spouse-parent-stem__${unit.id}__${leftPerson.id}`,
        x1: leftX,
        y1: yTop + NODE_HEIGHT,
        x2: leftX,
        y2: parentBarY,
        color: 'parent',
      },
      {
        id: `spouse-parent-stem__${unit.id}__${rightPerson.id}`,
        x1: rightX,
        y1: yTop + NODE_HEIGHT,
        x2: rightX,
        y2: parentBarY,
        color: 'parent',
      },
    );

    // Intentionally avoid drawing a center pass-through inside the couple cards.

    descendantAnchorByUnit.set(unit.id, {
      x: (leftX + rightX) / 2,
      y: parentBarY,
    });
  }

  for (const [childPersonId, parentUnitId] of layout.primaryParentUnitByPerson.entries()) {
    const childUnitId = layout.personToUnit.get(childPersonId);
    const parentLevel = layout.unitLevel.get(parentUnitId);
    const childLevel = childUnitId ? layout.unitLevel.get(childUnitId) : undefined;
    if (parentLevel === undefined || childLevel === undefined) continue;
    if (childLevel !== parentLevel + 1) continue;
    if (!connectorChildrenByUnit.has(parentUnitId)) {
      connectorChildrenByUnit.set(parentUnitId, new Set());
    }
    connectorChildrenByUnit.get(parentUnitId)!.add(childPersonId);
  }

  for (const [parentUnitId, childPersonSet] of connectorChildrenByUnit.entries()) {
    const childPersonIds = [...childPersonSet];
    if (childPersonIds.length === 0) continue;
    const parentAnchor = descendantAnchorByUnit.get(parentUnitId);
    const parentUnit = layout.unitById.get(parentUnitId);
    if (!parentAnchor || !parentUnit) continue;

    if (parentUnit.members.length === 1) {
      const memberId = parentUnit.members[0];
      const memberAnchor = anchorByPerson.get(memberId);
      if (memberAnchor) {
        connectors.push({
          id: `parent-stem__${parentUnitId}__${memberId}`,
          x1: memberAnchor.x,
          y1: memberAnchor.bottomY,
          x2: memberAnchor.x,
          y2: parentAnchor.y,
          color: 'parent',
        });
      }
    }

    const childTargets = childPersonIds
      .map((childPersonId) => {
        const personAnchor = anchorByPerson.get(childPersonId);
        if (!personAnchor) return null;
        return {
          childPersonId,
          x: personAnchor.x,
          topY: personAnchor.topAnchorY,
        };
      })
      .filter((target): target is { childPersonId: string; x: number; topY: number } => !!target)
      .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.childPersonId.localeCompare(b.childPersonId)));

    if (childTargets.length === 0) continue;

    if (childTargets.length === 1) {
      const onlyChild = childTargets[0];
      if (Math.abs(parentAnchor.x - onlyChild.x) < 0.5) {
        connectors.push({
          id: `single-child-direct__${parentUnitId}__${onlyChild.childPersonId}`,
          x1: parentAnchor.x,
          y1: parentAnchor.y,
          x2: parentAnchor.x,
          y2: onlyChild.topY,
          color: 'parent',
        });
      } else {
        const bendY = parentAnchor.y + CONNECTOR_DROP;
        connectors.push(
          {
            id: `single-child-drop__${parentUnitId}__${onlyChild.childPersonId}`,
            x1: parentAnchor.x,
            y1: parentAnchor.y,
            x2: parentAnchor.x,
            y2: bendY,
            color: 'parent',
          },
          {
            id: `single-child-shift__${parentUnitId}__${onlyChild.childPersonId}`,
            x1: Math.min(parentAnchor.x, onlyChild.x),
            y1: bendY,
            x2: Math.max(parentAnchor.x, onlyChild.x),
            y2: bendY,
            color: 'parent',
          },
          {
            id: `single-child-rise__${parentUnitId}__${onlyChild.childPersonId}`,
            x1: onlyChild.x,
            y1: bendY,
            x2: onlyChild.x,
            y2: onlyChild.topY,
            color: 'parent',
          }
        );
      }
      continue;
    }

    const dropY = parentAnchor.y + CONNECTOR_DROP;
    const barY = dropY + CONNECTOR_BAR_GAP;
    const minX = Math.min(...childTargets.map((target) => target.x), parentAnchor.x);
    const maxX = Math.max(...childTargets.map((target) => target.x), parentAnchor.x);

    connectors.push({
      id: `drop__${parentUnitId}`,
      x1: parentAnchor.x,
      y1: parentAnchor.y,
      x2: parentAnchor.x,
      y2: dropY,
      color: 'parent',
    });

    connectors.push({
      id: `drop-to-bar__${parentUnitId}`,
      x1: parentAnchor.x,
      y1: dropY,
      x2: parentAnchor.x,
      y2: barY,
      color: 'parent',
    });

    if (minX !== maxX) {
      connectors.push({
        id: `children-bar__${parentUnitId}`,
        x1: minX,
        y1: barY,
        x2: maxX,
        y2: barY,
        color: 'parent',
      });
    }

    for (const child of childTargets) {
      connectors.push({
        id: `child-link__${parentUnitId}__${child.childPersonId}`,
        x1: child.x,
        y1: barY,
        x2: child.x,
        y2: child.topY,
        color: 'parent',
      });
    }
  }

  return { nodes, connectors };
}

const FamilyTree: React.FC<FamilyTreeProps> = ({ persons, relationships, isAdmin, onAddRelative, onPersonClick }) => {
  const { nodes, connectors } = useMemo(
    () => buildRenderLayer(persons, relationships, isAdmin, onAddRelative),
    [persons, relationships, isAdmin, onAddRelative]
  );
  const connectorJoints = useMemo(() => {
    const counts = new Map<string, { x: number; y: number; count: number }>();
    for (const segment of connectors) {
      if (segment.color !== 'parent') continue;
      const endpoints = [
        { x: segment.x1, y: segment.y1 },
        { x: segment.x2, y: segment.y2 },
      ];
      for (const endpoint of endpoints) {
        const key = `${endpoint.x}|${endpoint.y}`;
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, { ...endpoint, count: 1 });
        }
      }
    }
    return [...counts.values()].filter((point) => point.count > 1);
  }, [connectors]);

  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const personById = useMemo(() => new Map(persons.map((person) => [person.id, person])), [persons]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const person = personById.get(node.id);
      if (person && onPersonClick) {
        onPersonClick(person);
      }
    },
    [personById, onPersonClick]
  );

  return (
    <div className="relative w-full h-full bg-zinc-950">
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-[1]">
        <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`}>
          {connectors.map((segment) => (
            <line
              key={segment.id}
              x1={segment.x1}
              y1={segment.y1}
              x2={segment.x2}
              y2={segment.y2}
              stroke={segment.color === 'spouse' ? SPOUSE_STROKE : PARENT_STROKE}
              strokeWidth={segment.color === 'spouse' ? 2.5 : 2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {connectorJoints.map((point) => (
            <circle key={`joint-${point.x}-${point.y}`} cx={point.x} cy={point.y} r={2.2} fill={PARENT_STROKE} />
          ))}
        </g>
      </svg>

      <ReactFlow
        className="relative z-[5]"
        nodes={nodes}
        edges={[]}
        onNodeClick={handleNodeClick}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.1}
        maxZoom={1.5}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        selectionOnDrag={false}
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        zoomOnDoubleClick
        onMove={(_, nextViewport) => setViewport(nextViewport)}
      >
        <Background color="#27272a" variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls className="bg-zinc-900 border-zinc-800 fill-zinc-400" />
        <MiniMap
          nodeColor={(node) => {
            if (node.type === 'person') {
              const data = node.data as PersonNodeData;
              return data.gender === 'M' ? '#3b82f6' : data.gender === 'F' ? '#ec4899' : '#a1a1aa';
            }
            return '#18181b';
          }}
          maskColor="rgba(0, 0, 0, 0.5)"
          className="bg-zinc-900 border-zinc-800"
          pannable
          zoomable
        />
        <Panel
          position="bottom-right"
          className="mb-3 mr-3 bg-zinc-900/95 p-2 rounded-lg border border-zinc-700 text-zinc-100 text-xs backdrop-blur-sm shadow-lg"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-indigo-500 rounded-full"></div>
              <span>Parent-child connectors</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-indigo-500 rounded-full"></div>
              <span>Parent pair bar</span>
            </div>
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
};

export default FamilyTree;
