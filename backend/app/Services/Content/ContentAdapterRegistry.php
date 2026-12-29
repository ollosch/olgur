<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;

final readonly class ContentAdapterRegistry
{
    public function __construct(
        private RuleAdapter $rule,
        private IndexEntryAdapter $indexEntry,
        private GameDatumAdapter $gameDatum,
    ) {}

    public function for(ContentEntityType $type): ContentEntityAdapter
    {
        return match ($type) {
            ContentEntityType::Rule => $this->rule,
            ContentEntityType::IndexEntry => $this->indexEntry,
            ContentEntityType::GameDatum => $this->gameDatum,
        };
    }

    public function tree(ContentEntityType $type): TreeContentAdapter
    {
        $adapter = $this->for($type);
        assert($adapter instanceof TreeContentAdapter);

        return $adapter;
    }
}
