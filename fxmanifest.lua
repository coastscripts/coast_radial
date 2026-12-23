fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'coast_radial'
author 'Coast Scripts'
description 'Radial menu for Qbox, based on qbx_radialmenu'
version '1.0.1'
license 'GPL-3.0'

dependencies {
    '/onesync',
    'ox_lib',
    'qbx_core',
}

shared_scripts {
    '@ox_lib/init.lua',
    '@qbx_core/modules/lib.lua',
    'shared/locale.lua',
}

client_scripts {
    '@qbx_core/modules/playerdata.lua',
    'client/*.lua',
}

server_scripts {
    'server/*.lua',
}

ui_page 'web/index.html'

files {
    'config/*.lua',
    'locales/*.json',
    'web/index.html',
    'web/style.css',
    'web/icons.js',
    'web/app.js',
    'web/*.woff2',
}
