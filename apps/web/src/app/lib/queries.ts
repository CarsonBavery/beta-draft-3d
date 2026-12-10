// Field selections shared by every page that shows holds, so the shape of a
// Hold / InventoryItem in the UI always matches @betadraft3d/types.

const DESIGN_FIELDS = `id name kind size modelUrl`;

export const HOLD_FIELDS = `
  id routeId inventoryItemId color colorName rotation
  position { x y z }
  normal { x y z }
  design { ${DESIGN_FIELDS} }
`;

export const INVENTORY_FIELDS = `
  id gymId color colorName quantity onWall available
  design { ${DESIGN_FIELDS} }
`;
