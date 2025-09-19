// bitsy bookmarklet
// original code from candle's website (https://kool.tools/bitsy/tools/bookmarklet/)
// doesn't work on itch version. Use webpage version
(() => {
  /** @type {[string, () => void][]} */
  const paintActions = [
    ["▨", makePaintTransformer((prev, x, y) => 1 - prev[y][x])],
    ["↕", makePaintTransformer((prev, x, y) => prev[7 - y][x])],
    ["↔", makePaintTransformer((prev, x, y) => prev[y][7 - x])],
    ["↱", makePaintTransformer((prev, x, y) => prev[7 - x][y])],

    ["⬆", makePaintTransformer((prev, x, y) => prev[(y + 1) % 8][x])],
    ["⬇", makePaintTransformer((prev, x, y) => prev[(y + 7) % 8][x])],
    ["⬅", makePaintTransformer((prev, x, y) => prev[y][(x + 1) % 8])],
    ["➡", makePaintTransformer((prev, x, y) => prev[y][(x + 7) % 8])],
  ];

  /** @type {[string, () => void][]} */
  const roomActions = [
    ["⬆", makeRoomTransformer((x, y) => [x, wrap(y - 1, 16)])],
    ["⬇", makeRoomTransformer((x, y) => [x, wrap(y + 1, 16)])],
    ["⬅", makeRoomTransformer((x, y) => [wrap(x - 1, 16), y])],
    ["➡", makeRoomTransformer((x, y) => [wrap(x + 1, 16), y])],
  ];

  function wrap(value, max) {
    return (value + max) % max;
  }

  function getCurrentPaintFrameData() {
    const frameIndex = paintTool.isCurDrawingAnimated
      ? paintTool.curDrawingFrameIndex
      : 0;
    return getDrawingFrameData(drawing, frameIndex);
  }

  function getCurrentRoom() {
    return room[roomIndex];
  }

  function makePaintTransformer(shade) {
    return () => {
      const next = getCurrentPaintFrameData();
      const prev = JSON.parse(JSON.stringify(next));
      next.forEach((row, y) =>
        row.forEach((pixel, x) => (row[x] = shade(prev, x, y))),
      );
      propagatePaintEdit();
    };
  }

  function makeRoomTransformer(transform) {
    return () => {
      const room_ = getCurrentRoom();
      const prev = JSON.parse(JSON.stringify(room_.tilemap));

      prev.forEach((row, y) =>
        row.forEach((tile, x) => {
          const [dx, dy] = transform(x, y);
          room_.tilemap[dy][dx] = row[x];
        }),
      );

      function transformObject(object) {
        const { x, y } = object;
        [object.x, object.y] = transform(x, y);
      }

      [...room_.items, ...room_.exits, ...room_.endings].forEach(
        transformObject,
      );

      Object.values(sprite)
        .filter((sprite) => sprite.room === room_.id)
        .forEach(transformObject);

      Object.values(room)
        .flatMap((room_) => room_.exits)
        .map((exit) => exit.dest)
        .filter((dest) => dest.room === room_.id)
        .map(transformObject);

      refreshGameData();
      // roomTool.drawEditMap();
    };
  }

  function propagatePaintEdit() {
    paintTool.updateCanvas();
    renderer.SetDrawingSource(drawing.drw, getDrawingImageSource(drawing));
    refreshGameData();
    // roomTool.drawEditMap();

    if (paintTool.explorer != null)
      paintTool.explorer.RenderThumbnail(paintTool.drawing.id);
    if (paintTool.isCurDrawingAnimated)
      renderAnimationPreview(roomTool.drawing.id);
  }

  function makeToolbar(actions) {
    const toolbar = document.createElement("div");
    toolbar.classList.add("navControl");
    toolbar.style.setProperty("width", "256px");
    toolbar.style.setProperty("flex-wrap", "wrap");
    actions.forEach(([label, action]) => {
      const button = document.createElement("button");
      button.innerText = label;
      button.style.setProperty("flex", "1");
      button.addEventListener("click", () => action());
      toolbar.appendChild(button);
    });
    return toolbar;
  }

  const roomToolbar = document.createElement("div");
  roomToolbar.classList.add("navControl");
  roomToolbar.style.setProperty("width", "512px");
  roomToolbar.style.setProperty("flex-wrap", "wrap");
  roomActions.forEach(([label, action]) => {
    const button = document.createElement("button");
    button.innerText = label;
    button.style.setProperty("width", "32px");
    button.addEventListener("click", () => action());
    roomToolbar.appendChild(button);
  });
  const roomPicker = document.createElement("select");
  roomPicker.style.setProperty("flex", "1");
  roomPicker.addEventListener("change", () => selectRoom(roomPicker.value));
  roomToolbar.appendChild(roomPicker);

  function refreshRoomPicker() {
    roomPicker.innerHTML = "";
    Object.values(room).forEach((room) => {
      const option = document.createElement("option");
      option.innerText = `${room.name} (${room.id})`;
      option.value = room.id;
      roomPicker.appendChild(option);
    });
    roomPicker.value = roomIndex;
  }

  refreshRoomPicker();
  roomPicker.addEventListener("click", refreshRoomPicker);

  // const colPicker = document.createElement("select");
  // colPicker.style.setProperty("flex", "1");
  // colPicker.addEventListener("change", () => {
  //   paintTool.getCurObject().col = colPicker.value;
  //   propagatePaintEdit();
  // });
  // document.getElementById("paintEditMain").appendChild(colPicker);

  const colNames = ["background", "tile", "sprite"];
  function refreshColPicker() {
    colPicker.innerHTML = "";
    const limit = Math.min(
      ...Object.values(palette).map((palette) => palette.colors.length),
    );
    for (let i = 0; i < limit; ++i) {
      const option = document.createElement("option");
      option.innerText = `COL ${i}` + (i < 3 ? ` (${colNames[i]})` : "");
      option.value = i;
      colPicker.appendChild(option);
    }
    colPicker.value = paintTool.getCurObject.col;
  }

  refreshColPicker();
  colPicker.addEventListener("click", refreshColPicker);

  window.getContrastingColor = (palId) => {
    if (!palId) palId = paletteTool.GetSelectedId();
    const background = getPal(palId)[0];
    const [r, g, b] = background;
    const l = (r + g + b) / (3 * 255);
    const nudge = l < 0.5 ? 32 : -32;
    return `rgb(${r + nudge}, ${g + nudge}, ${b + nudge})`;
  };

  document
    .getElementById("paintNavigationControls")
    .insertAdjacentElement("afterEnd", makeToolbar(paintActions));
  document
    .getElementsByClassName("navControl bitsy-playmode-hide")[0]
    .insertAdjacentElement("afterEnd", roomToolbar);

  // const playModeCheck = document.getElementById("playModeCheck");
  // playModeCheck.addEventListener("input", () => {
  //   document
  //     .getElementById("editorWindow")
  //     .classList.toggle("playtest", playModeCheck.checked);
  // });
  //
  // const style = document.createElement("style");
  // document.head.appendChild(style);
  // style.innerHTML = [
  //   ".playtest .panel { background-image: repeating-linear-gradient( -45deg, transparent, transparent .5em, pink .5em, pink 1em ); }",
  // ].join("\n");
})();
