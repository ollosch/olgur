<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Module;
use App\Rules\UniqueModuleFormation;
use App\Rules\UniqueModuleSop;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Validation\Rule;

trait ValidatesGameDatum
{
    use ClassifiesDraftChange;

    /**
     * The shared validation definition for creating or updating Game data.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    protected function gameDatumValidationRules(Module $module, ?GameDatum $ignored = null): array
    {
        $submittedType = $this->input('type');
        $type = is_string($submittedType) ? $submittedType : '';

        $slug = Rule::unique('game_data', 'slug')
            ->where('module_id', $module->id)
            ->where('type', $type);

        if ($ignored instanceof GameDatum) {
            $slug->ignore($ignored);
        }

        return [
            'type' => [
                'required',
                Rule::enum(GameDataType::class),
                new UniqueModuleSop($module, $ignored),
                new UniqueModuleFormation($module, $ignored),
            ],
            'slug' => ['required', 'string', 'max:255', $slug],
            'name' => ['required', 'string', 'max:255'],
            'content' => ['required', 'array'],
            'classification' => $this->draftClassificationRule(),
        ];
    }
}
