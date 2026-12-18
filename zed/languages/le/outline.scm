; Outline of a Logical English document.
; Sections show their header and their name. Rules show their conclusion,
; with the rule label before it. Facts without a label are left out: a
; knowledge base or a scenario can have hundreds of them.

; ------------------------------------------------------------------ Sections

(templates "the templates are" @name) @item
(functions "the functions are" @name) @item
(ontology "the ontology is" @name) @item
(constants "the constants are" @name) @item
(prefixes "the prefixes are" @name) @item
(rdf_properties "the RDF properties are" @name) @item

(knowledge_base "the knowledge base" @context name: (name) @name) @item
(knowledge_base !name "the knowledge base" @name) @item

(contract "the contract" @context name: (name) @name) @item
(contract !name "the contract" @name) @item

(include
  [
    "the knowledge base"
    "the facts background includes these resources"
  ] @context
  name: (name) @name) @item
(include
  !name
  [
    "the knowledge base"
    "the facts background includes these resources"
  ] @name) @item

(scenario "scenario" @context name: (name) @name) @item
(query "query" @context name: (name) @name) @item

(section_marker "section" @context name: (name) @name) @item
(section_marker "the annexes to the contract are" @name) @item

; ---------------------------------------------------------- Rules and facts

(rule
  label: (rule_label name: (name) @context)
  conclusion: (sentence) @name) @item
(rule !label conclusion: (sentence) @name) @item

(fact
  label: (rule_label name: (name) @context)
  conclusion: (sentence) @name) @item

; ----------------------------------------------------------- Quantity models

(quantity_model "model" @context name: (model_name) @name) @item
(model_scenario "scenario" @context name: (scenario_name) @name) @item
