# coast_radial

![Coast Radial](.github/cover.jpg)

Radial menu for Qbox by Coast Scripts. It uses the menu, config and events of [qbx_radialmenu](https://github.com/Qbox-project/qbx_radialmenu) with a new interface.

## Screenshots

| Main menu | Vehicle doors |
|---|---|
| ![Main menu](.github/main.jpg) | ![Vehicle doors](.github/vehicle-doors.jpg) |
| **Interaction** | **Clothing** |
| ![Interaction](.github/interaction.jpg) | ![Clothing](.github/clothing.jpg) |

## Installation

1. Put the `coast_radial` folder in your `resources` folder.
2. Remove `ensure qbx_radialmenu` from `server.cfg`. The two must not run together.
3. Add `ensure coast_radial` after `ox_lib` and `qbx_core`.
4. Press **F3** in game.

## Configuration

- `config/client.lua`: same file as in qbx_radialmenu. You can drop in your existing config.
- `config/settings.lua`: language (`tr`, `en`, `de`, `es`) and key.
- `locales/*.json`: translations. Menu labels are under `menu`; a label without a translation is shown as written in the config.

## Differences from qbx_radialmenu

- New NUI instead of the ox_lib radial.
- The vehicle section is only shown inside a vehicle, so there is no flip option.
- `AddOption` and `RemoveOption` work, also through the `qbx_radialmenu` and `qb-radialmenu` export names. Items added with `lib.addRadialItem` are not shown.
- More than 8 items on a page continue on a "More" page.
- The trunk loops only run while a player is in a trunk.

## Türkçe

1. `coast_radial` klasörünü `resources` içine atın.
2. `server.cfg` içinden `ensure qbx_radialmenu` satırını kaldırın.
3. `ox_lib` ve `qbx_core` satırlarından sonra `ensure coast_radial` ekleyin.
4. Dil ve tuş `config/settings.lua`, menü içeriği `config/client.lua` dosyasındadır.

## License

GPL-3.0, see `LICENSE`. Based on qbx_radialmenu by the Qbox Project, modified in December 2026.

Icons: Font Awesome Free (`FontAwesome-LICENSE.txt`). Font: Manrope (`Manrope-OFL.txt`).
