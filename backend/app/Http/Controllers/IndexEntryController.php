<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\DraftMutation;
use App\Http\Requests\DeleteIndexEntryRequest;
use App\Http\Requests\StoreIndexEntryRequest;
use App\Http\Requests\UpdateIndexEntryRequest;
use App\Http\Resources\IndexEntryResource;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final class IndexEntryController
{
    /**
     * Display a listing of index entries for the given module.
     */
    public function index(System $system, Module $module): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', [IndexEntry::class, $system, $module]);

        return IndexEntryResource::collection($module->indexEntries()->get());
    }

    /**
     * Store a newly created index entry within the given module.
     */
    public function store(StoreIndexEntryRequest $request, System $system, Module $module, DraftMutation $draftMutation): IndexEntryResource
    {
        Gate::authorize('create', [IndexEntry::class, $system, $module]);

        $validated = $request->validated();

        $classification = $request->draftClassification();

        unset($validated['classification']);

        /** @var User $user */
        $user = Auth::user();

        return new IndexEntryResource(
            $draftMutation->createIndexEntry($module, $validated, $user, $classification)
        );
    }

    /**
     * Display the specified index entry.
     */
    public function show(System $system, Module $module, IndexEntry $indexEntry): IndexEntryResource
    {
        Gate::authorize('view', [IndexEntry::class, $system, $module]);

        return new IndexEntryResource($indexEntry);
    }

    /**
     * Update the specified index entry.
     */
    public function update(UpdateIndexEntryRequest $request, System $system, Module $module, IndexEntry $indexEntry, DraftMutation $draftMutation): IndexEntryResource
    {
        Gate::authorize('update', [IndexEntry::class, $system, $module]);

        $validated = $request->validated();

        $classification = $request->draftClassification();

        unset($validated['classification']);

        /** @var User $user */
        $user = Auth::user();

        return new IndexEntryResource(
            $draftMutation->updateIndexEntry($module, $indexEntry, $validated, $user, $classification)
        );
    }

    /**
     * Remove the specified index entry.
     *
     * A `mode` payload of `recursive` removes the entry's entire subtree; the
     * default `re_parent` mode moves direct children up to the deleted entry's
     * parent instead.
     */
    public function destroy(
        DeleteIndexEntryRequest $request,
        System $system,
        Module $module,
        IndexEntry $indexEntry,
        DraftMutation $draftMutation,
    ): Response {
        Gate::authorize('delete', [IndexEntry::class, $system, $module]);

        /** @var User $user */
        $user = Auth::user();

        $draftMutation->deleteIndexEntry(
            $module,
            $indexEntry,
            $request->mode(),
            $user,
            $request->draftClassification(),
        );

        return response()->noContent();
    }
}
