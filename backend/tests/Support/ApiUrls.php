<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;

final class ApiUrls
{
    public static function system(System $system, string $suffix = ''): string
    {
        return self::append('/api/systems/'.$system->id, $suffix);
    }

    public static function module(System $system, Module $module, string $suffix = ''): string
    {
        return self::append('/api/systems/'.$system->id.'/modules/'.$module->id, $suffix);
    }

    public static function versionContent(System $system, Module $module, ModuleVersion $version, string $kind): string
    {
        return self::module($system, $module, 'versions/'.$version->id.'/'.$kind);
    }

    public static function versionAmend(System $system, Module $module, ModuleVersion $version): string
    {
        return self::module($system, $module, 'versions/'.$version->id.'/amend');
    }

    private static function append(string $base, string $suffix): string
    {
        return $suffix === '' ? $base : $base.'/'.mb_ltrim($suffix, '/');
    }
}
