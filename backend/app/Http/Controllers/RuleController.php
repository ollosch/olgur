<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\DraftMutation;
use App\Http\Requests\DeleteRuleRequest;
use App\Http\Requests\StoreRuleRequest;
use App\Http\Requests\UpdateRuleRequest;
use App\Http\Resources\RuleResource;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final class RuleController
{
    /**
     * Display a listing of rules for the given module.
     */
    public function index(System $system, Module $module): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', [Rule::class, $system, $module]);

        return RuleResource::collection(
            $module->rules()->with('module')->orderBy('sort_order')->get()
        );
    }

    /**
     * Store a newly created rule within the given module.
     */
    public function store(
        StoreRuleRequest $request,
        System $system,
        Module $module,
        DraftMutation $draftMutation,
    ): RuleResource {
        Gate::authorize('create', [Rule::class, $system, $module]);

        $validated = $request->validated();

        $classification = $request->draftClassification();

        unset($validated['classification']);

        /** @var User $user */
        $user = Auth::user();

        return new RuleResource(
            $draftMutation->createRule($module, $validated, $user, $classification)
        );
    }

    /**
     * Display the specified rule.
     */
    public function show(System $system, Module $module, Rule $rule): RuleResource
    {
        Gate::authorize('view', [Rule::class, $system, $module]);

        $rule->setRelation('module', $module);

        return new RuleResource($rule);
    }

    /**
     * Update the specified rule.
     */
    public function update(
        UpdateRuleRequest $request,
        System $system,
        Module $module,
        Rule $rule,
        DraftMutation $draftMutation,
    ): RuleResource {
        Gate::authorize('update', [Rule::class, $system, $module]);

        $validated = $request->validated();

        $classification = $request->draftClassification();

        unset($validated['classification']);

        /** @var User $user */
        $user = Auth::user();

        return new RuleResource(
            $draftMutation->updateRule($module, $rule, $validated, $user, $classification)
        );
    }

    /**
     * Remove the specified rule.
     *
     * A `mode` payload of `recursive` removes the rule's entire subtree; the
     * default `re_parent` mode moves direct children up to the deleted rule's
     * parent instead.
     */
    public function destroy(
        DeleteRuleRequest $request,
        System $system,
        Module $module,
        Rule $rule,
        DraftMutation $draftMutation,
    ): Response {
        Gate::authorize('delete', [Rule::class, $system, $module]);

        /** @var User $user */
        $user = Auth::user();

        $draftMutation->deleteRule(
            $module,
            $rule,
            $request->mode(),
            $user,
            $request->draftClassification(),
        );

        return response()->noContent();
    }
}
