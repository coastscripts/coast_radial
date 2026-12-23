local language = require 'config.settings'.language

if not LoadResourceFile(cache.resource, ('locales/%s.json'):format(language)) then
    print(('^3[%s] config/settings.lua: language "%s" not found, using English^0'):format(cache.resource, language))
    language = 'en'
end

lib.locale(language)
