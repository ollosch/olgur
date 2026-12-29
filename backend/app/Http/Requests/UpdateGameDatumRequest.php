<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesGameDatum;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateGameDatumRequest extends FormRequest
{
    use ValidatesGameDatum;

    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', [GameDatum::class, $system, $module]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        /** @var Module $module */
        $module = $this->route('module');

        /** @var GameDatum $gameDatum */
        $gameDatum = $this->route('game_datum');

        return $this->gameDatumValidationRules($module, $gameDatum);
    }
}
